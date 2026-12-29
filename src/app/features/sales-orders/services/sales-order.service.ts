import type { CustomerOptions } from '../models/sales-order.model';
import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { 
  SalesOrder, 
  SalesOrderFilters,
  SalesOrderTrend, 
  SalesOrderExportFilters,
  SalesOrderOperationStats,
  SalesOrderExportType,
  PaginationParams, 
  PaginatedResponse,
  SalesOrderFormData,
  SalesOrderProductsSummaryParams,
  WaitingBackorder,
  SalesOrderDetailPayload,
  SalesOrderDetailResponse,
  RegenerateSalesDocumentResponse,
  TicketReciboResponse,
  normalizeTicketReciboResponse,
  normalizeSalesOrderDiscountSummary,
  SalesDocumentLanguage
} from '../models/sales-order.model';
import {
  RegisterSalesOrderPaymentPayload,
  SalesOrderPaymentQuote,
  RegisterSalesOrderPaymentResponse,
  SalesOrderPayment,
  SalesOrderPaymentDocument,
  SalesOrderPaymentsListResponse,
  SalesOrderPaymentsSummary,
} from '../models/sales-order-payment.model';
import { environment } from '../../../../environments/environment';
import {
  ManualCajaSetting,
  SalesOrderCreationSettings,
  SalesOrderRules,
  defaultSalesOrderCreationSettings,
  defaultSalesOrderRules,
} from '../models/sales-order-creation-settings.model';
import {
  ProductMovements,
  SalesOrderChanges,
  SalesOrderChangesResult,
} from '../models/sales-order-changes.model';

export interface SalesOrderSellerPatchResult {
  seller_user?: SalesOrder['seller_user'];
  assigned_seller_user?: SalesOrder['assigned_seller_user'];
}

import {
  OrderConfirmationCompose,
  OrderConfirmationPayload,
  OrderConfirmationResult,
} from '../models/order-confirmation.model';

@Injectable({
  providedIn: 'root'
})
export class SalesOrderService {
  private readonly baseUrl = `${environment.api}/tenant/sales-orders`;

  /** Últimas reglas leídas: la lista abre con ellas sin parpadear. */
  readonly rules = signal<SalesOrderRules>(defaultSalesOrderRules());
  /** Facturación antes de salir encendida: folios RE, CN, CR y N. */
  readonly deliveryBilling = signal(false);

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  /**
   * Get paginated list of sales orders with filters
   */
  getOrders(
    filters: SalesOrderFilters,
    pagination: PaginationParams
  ): Observable<PaginatedResponse<SalesOrder>> {
    const params = this.listFilterParams(filters)
      .set('page', pagination.page.toString())
      .set('limit', pagination.limit.toString());

    return this.http.get<PaginatedResponse<SalesOrder>>(this.baseUrl, { params })
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  /** Órdenes por atender, con los filtros del listado (permiso ViewOperationStats). */
  getOperationStats(filters: SalesOrderFilters): Observable<SalesOrderOperationStats> {
    return this.http
      .get<SalesOrderOperationStats>(`${this.baseUrl}/operation-stats`, { params: this.listFilterParams(filters) })
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Últimos 12 meses. Usa los mismos filtros del listado, sin paginar. */
  getSalesTrend(filters: SalesOrderFilters): Observable<SalesOrderTrend> {
    return this.http
      .get<SalesOrderTrend>(`${this.baseUrl}/sales-trend`, {
        params: this.listFilterParams(filters),
      })
      .pipe(catchError((error) => this.handleError(error)));
  }

  private listFilterParams(filters: SalesOrderFilters): HttpParams {
    let params = new HttpParams();

    if (filters.search) {
      params = params.set('search', filters.search);
    }
    if (filters.status || filters.general_status) {
      const status = filters.general_status || filters.status;
      if (Array.isArray(status)) {
        for (const value of status) {
          if (value) params = params.append('general_status', String(value));
        }
      } else if (status) {
        params = params.set('general_status', String(status));
      }
    }
    if (filters.payment_status) {
      params = params.set('payment_status', filters.payment_status);
    }
    if (filters.collection_channel) {
      params = params.set('collection_channel', filters.collection_channel);
    }
    if (filters.sales_order_type) {
      params = params.set('sales_order_type', filters.sales_order_type);
    }
    if (filters.sale_scope) {
      params = params.set('sale_scope', filters.sale_scope);
    }
    if (filters.customer_id) {
      params = params.set('customer_id', filters.customer_id.toString());
    }
    if (filters.with_downloads) {
      params = params.set('with_downloads', 'true');
    }
    if (filters.fiscal_configuration_id) {
      params = params.set('fiscal_configuration_id', filters.fiscal_configuration_id);
    }
    if (filters.billing_branch_id) {
      params = params.set('billing_branch_id', filters.billing_branch_id);
    }
    if (filters.dateFrom) {
      params = params.set('created_from', filters.dateFrom);
    }
    if (filters.dateTo) {
      params = params.set('created_to', filters.dateTo);
    }
    if (filters.is_credit === true) {
      params = params.set('is_credit', 'true');
    }
    if (filters.exclude_paid) {
      params = params.set('exclude_paid', 'true');
    }
    if (filters.has_advance) {
      params = params.set('has_advance', 'true');
    }
    if (filters.invoiced != null) {
      params = params.set('invoiced', String(filters.invoiced));
    }
    if (filters.remission) {
      params = params.set('remission', 'true');
    }
    if (filters.customer_razon) {
      params = params.set('customer_razon', filters.customer_razon);
    }
    if (filters.document_kind) {
      params = params.set('document_kind', filters.document_kind);
    }
    if (filters.with_ai != null) {
      params = params.set('with_ai', String(filters.with_ai));
    }
    if (filters.focus) {
      params = params.set('focus', filters.focus);
    }

    return params;
  }

  /**
   * Get single sales order by ID
   */
  getOrderById(id: string): Observable<SalesOrder> {
    return this.http.get<SalesOrder>(`${this.baseUrl}/${id}`)
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  getOrderDetailById(id: string): Observable<SalesOrderDetailPayload> {
    return this.http.get<SalesOrderDetailResponse>(`${this.baseUrl}/${id}`)
      .pipe(
        map((response) => this.normalizeDetailPayload(response.data)),
        catchError(error => this.handleError(error))
      );
  }

  getPayments(orderId: string): Observable<{
    payments: SalesOrderPayment[];
    summary: SalesOrderPaymentsSummary | null;
  }> {
    return this.http
      .get<SalesOrderPaymentsListResponse>(`${this.baseUrl}/${orderId}/payments`)
      .pipe(
        map((response) => {
          const payments = response.payments ?? response.data?.payments ?? [];
          const summary = response.summary ?? response.data?.summary ?? null;
          return { payments, summary };
        }),
        catchError((error) => this.handleError(error))
      );
  }

  /**
   * Register a payment and optionally upload a receipt document.
   */
  registerPayment(
    orderId: string,
    payload: RegisterSalesOrderPaymentPayload,
    file?: File | null
  ): Observable<RegisterSalesOrderPaymentResponse> {
    return this.http
      .post<unknown>(`${this.baseUrl}/${orderId}/payments`, payload)
      .pipe(
        map((response) => this.normalizeRegisterPaymentResponse(response)),
        switchMap((result) => {
          if (!file || !result.payment?.id) {
            return of(result);
          }
          return this.uploadPaymentDocument(orderId, result.payment.id, file).pipe(
            map((document) => ({
              ...result,
              payment: {
                ...result.payment,
                documents: [...(result.payment.documents ?? []), document],
              },
            }))
          );
        }),
        catchError((error) => this.handleError(error))
      );
  }

  getPaymentQuote(orderId: string, date: string): Observable<SalesOrderPaymentQuote> {
    return this.http.get<SalesOrderPaymentQuote>(`${this.baseUrl}/${orderId}/payments/quote`, { params: { date } });
  }

  deletePayment(orderId: string, paymentId: string): Observable<void> {
    return this.http
      .delete<void>(`${this.baseUrl}/${orderId}/payments/${paymentId}`)
      .pipe(catchError((error) => this.handleError(error)));
  }

  getPaymentDocuments(
    orderId: string,
    paymentId: string
  ): Observable<SalesOrderPaymentDocument[]> {
    return this.http
      .get<unknown>(`${this.baseUrl}/${orderId}/payments/${paymentId}/documents`)
      .pipe(
        map((response) => this.normalizeDocumentsResponse(response)),
        catchError((error) => this.handleError(error))
      );
  }

  uploadPaymentDocument(
    orderId: string,
    paymentId: string,
    file: File,
    notes?: string
  ): Observable<SalesOrderPaymentDocument> {
    const formData = new FormData();
    formData.append('file', file);
    if (notes?.trim()) {
      formData.append('notes', notes.trim());
    }
    return this.http
      .post<unknown>(`${this.baseUrl}/${orderId}/payments/${paymentId}/documents`, formData)
      .pipe(
        map((response) => this.normalizeDocumentResponse(response)),
        catchError((error) => this.handleError(error))
      );
  }

  deletePaymentDocument(
    orderId: string,
    paymentId: string,
    documentId: string
  ): Observable<void> {
    return this.http
      .delete<void>(
        `${this.baseUrl}/${orderId}/payments/${paymentId}/documents/${documentId}`
      )
      .pipe(catchError((error) => this.handleError(error)));
  }

  private normalizeDetailPayload(payload: SalesOrderDetailPayload): SalesOrderDetailPayload {
    if (!payload?.header) {
      return payload;
    }

    const payments = payload.payments ?? payload.header.payments ?? [];
    const payments_summary =
      payload.payments_summary ?? payload.header.payments_summary;
    const payment_display =
      payload.payment_display ?? payload.header.payment_display;

    const discount_summary =
      normalizeSalesOrderDiscountSummary(
        payload.discount_summary ??
          payload.header.discount_summary ??
          this.buildDiscountSummaryFallback(payload)
      ) ?? undefined;

    const header: SalesOrder = {
      ...payload.header,
      payments,
      payments_summary,
      payment_display,
      discount_summary,
      global_discount_amount:
        payload.header.global_discount_amount ?? discount_summary?.global_discount_amount,
      payment_status:
        (payments_summary?.payment_status as SalesOrder['payment_status']) ??
        payload.header.payment_status,
    };

    return {
      ...payload,
      header,
      payments,
      payments_summary,
      payment_display,
      discount_summary,
    };
  }

  private buildDiscountSummaryFallback(payload: SalesOrderDetailPayload): Record<string, unknown> | null {
    const appliedGlobal = payload.applied_global_discount;
    const appliedLines = payload.applied_line_discounts;
    const header = payload.header;
    const globalAmount = header?.global_discount_amount;

    if (!appliedGlobal && !appliedLines?.length && globalAmount == null) {
      return null;
    }

    const lineDiscountTotal = (appliedLines ?? []).reduce(
      (sum, item) =>
        sum +
        Number(item.discount_amount ?? item.line_discount_amount ?? 0),
      0
    );

    const resolvedGlobalAmount = Number(
      globalAmount ?? appliedGlobal?.discount_amount ?? 0
    );

    return {
      line_discount_total: lineDiscountTotal,
      global_discount_amount: resolvedGlobalAmount,
      discount_total: lineDiscountTotal + resolvedGlobalAmount,
      line_items: appliedLines ?? [],
      global_discount: appliedGlobal ?? null,
    };
  }

  private normalizeRegisterPaymentResponse(
    response: unknown
  ): RegisterSalesOrderPaymentResponse {
    const body = this.unwrapData(response);
    const payment = (body['payment'] ?? body) as SalesOrderPayment;
    const summary = (body['summary'] ?? {}) as SalesOrderPaymentsSummary;
    return { payment, summary };
  }

  private normalizeDocumentsResponse(response: unknown): SalesOrderPaymentDocument[] {
    const body = this.unwrapData(response);
    const documents = body['documents'] ?? body['data'];
    return Array.isArray(documents) ? (documents as SalesOrderPaymentDocument[]) : [];
  }

  private normalizeDocumentResponse(response: unknown): SalesOrderPaymentDocument {
    const body = this.unwrapData(response);
    const document = (body['document'] ?? body['data'] ?? body) as SalesOrderPaymentDocument;
    return document;
  }

  private unwrapData(response: unknown): Record<string, unknown> {
    if (!response || typeof response !== 'object') {
      return {};
    }
    const body = response as Record<string, unknown>;
    if (body['data'] && typeof body['data'] === 'object' && !Array.isArray(body['data'])) {
      return body['data'] as Record<string, unknown>;
    }
    return body;
  }

  getCreationSettings(): Observable<SalesOrderCreationSettings> {
    return this.http.get<SalesOrderCreationSettings>(`${this.baseUrl}/creation-settings`).pipe(
      map((body) => this.normalizeCreationSettings(body)),
      tap((settings) => {
        this.rules.set(settings.rules);
        this.deliveryBilling.set(settings.delivery_billing === true);
      }),
      catchError(() => of(defaultSalesOrderCreationSettings())),
    );
  }

  updateCreationSettings(
    fields: SalesOrderCreationSettings['fields'],
    routesEnabled?: boolean,
  ): Observable<SalesOrderCreationSettings> {
    return this.http
      .put<SalesOrderCreationSettings>(`${this.baseUrl}/creation-settings`, {
        fields,
        ...(routesEnabled == null ? {} : { routes_enabled: routesEnabled }),
      })
      .pipe(
        map((body) => this.normalizeCreationSettings(body)),
        catchError((error) => this.handleError(error)),
      );
  }

  private normalizeCreationSettings(body: SalesOrderCreationSettings | null | undefined): SalesOrderCreationSettings {
    const defaults = defaultSalesOrderCreationSettings();
    const rules = { ...defaults.rules, ...(body?.rules ?? {}) };
    const incoming = body?.fields;
    if (!incoming) return { ...defaults, rules };
    const fields = { ...defaults.fields };
    (Object.keys(fields) as (keyof typeof fields)[]).forEach((key) => {
      const row = incoming[key];
      if (!row) return;
      fields[key] = {
        ...fields[key],
        visible: fields[key].locked ? true : row.visible !== false,
        required: fields[key].locked ? true : !!row.required,
        default_value: row.default_value ?? fields[key].default_value,
        locked: fields[key].locked,
        only_when_shipping: row.only_when_shipping ?? fields[key].only_when_shipping,
      };
    });
    const routes = Array.isArray(body?.routes) ? body.routes : [];
    const manualCaja = Array.isArray(body?.manual_caja) ? body.manual_caja : [];
    return {
      rules,
      fields,
      routes_enabled: body?.routes_enabled === true,
      routes,
      manual_caja: manualCaja,
      allow_out_of_stock: body?.allow_out_of_stock === true,
      delivery_billing: body?.delivery_billing === true,
      credit_hold: body?.credit_hold === true,
    };
  }

  /** Reglas propias de la organización (parcial: solo lo que cambia). */
  updateRules(patch: Partial<SalesOrderRules>): Observable<SalesOrderRules> {
    return this.http
      .put<{ rules: SalesOrderRules }>(`${this.baseUrl}/creation-settings/rules`, patch)
      .pipe(map((body) => ({ ...defaultSalesOrderRules(), ...body.rules })), tap((rules) => this.rules.set(rules)), catchError((error) => this.handleError(error)));
  }

  /** Cambios de una orden desde la ventana completa: solo viaja lo que cambió. */
  applyChanges(id: string, changes: SalesOrderChanges): Observable<SalesOrderChangesResult> {
    return this.http
      .post<SalesOrderChangesResult>(`${this.baseUrl}/${id}/changes`, changes)
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Últimos movimientos de un producto: con este cliente, ventas y compras (si tiene permiso). */
  /** Grupos de WhatsApp para avisar que cambió una orden. */
  getConfirmation(orderId: string): Observable<OrderConfirmationCompose> {
    return this.http
      .get<OrderConfirmationCompose>(`${this.baseUrl}/${orderId}/confirmation`)
      .pipe(catchError((error) => this.handleError(error)));
  }

  sendConfirmation(orderId: string, payload: OrderConfirmationPayload): Observable<OrderConfirmationResult> {
    return this.http
      .post<OrderConfirmationResult>(`${this.baseUrl}/${orderId}/confirmation`, payload)
      .pipe(catchError((error) => this.handleError(error)));
  }

  getConfirmationGroups(): Observable<{ data: { id: string; name: string }[] }> {
    return this.http
      .get<{ data: { id: string; name: string }[] }>(`${this.baseUrl}/confirmation-groups`)
      .pipe(catchError((error) => this.handleError(error)));
  }

  getNoticeGroups(): Observable<{ data: { id: string; name: string }[] }> {
    return this.http
      .get<{ data: { id: string; name: string }[] }>(`${this.baseUrl}/notice-groups`)
      .pipe(catchError((error) => this.handleError(error)));
  }

  getProductMovements(
    productId: string,
    options: { customerId?: string | number | null; excludeOrderId?: string | null } = {},
  ): Observable<ProductMovements> {
    let params = new HttpParams();
    if (options.customerId) params = params.set('customer_id', String(options.customerId));
    if (options.excludeOrderId) params = params.set('exclude_order_id', options.excludeOrderId);
    return this.http
      .get<ProductMovements>(`${this.baseUrl}/product-movements/${productId}`, { params })
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Órdenes sin stock (por organización). */
  updateStockPolicy(allowOutOfStock: boolean): Observable<{ allow_out_of_stock: boolean }> {
    return this.http
      .put<{ allow_out_of_stock: boolean }>(`${this.baseUrl}/creation-settings/stock-policy`, {
        allow_out_of_stock: allowOutOfStock,
      })
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Órdenes manuales a caja, por razón social. */
  updateManualCaja(
    items: {
      fiscal_configuration_id: string;
      manual_orders_to_caja: boolean;
      default_selection_assembly?: boolean | null;
      default_for_shipping?: boolean | null;
    }[],
  ): Observable<ManualCajaSetting[]> {
    return this.http
      .put<ManualCajaSetting[]>(`${this.baseUrl}/creation-settings/manual-caja`, { items })
      .pipe(catchError((error) => this.handleError(error)));
  }

  /**
   * Create new sales order
   */
  createOrder(data: SalesOrderFormData): Observable<SalesOrder> {
    console.log('[SalesOrder] Creating order', {
      fiscal_configuration_id: data.fiscal_configuration_id,
      billing_branch_id: data.billing_branch_id,
      warehouse_id: data.warehouse_id,
      line_items: data.line_items.length,
    });

    return this.http.post<SalesOrder>(this.baseUrl, data)
      .pipe(
        tap(order => {
          console.log('[SalesOrder] Order created successfully', { id: order.id });
        }),
        catchError(error => {
          console.error('[SalesOrder] Failed to create order', error);
          return this.handleError(error);
        })
      );
  }

  /**
   * Clona una orden manual; solo cambian los conceptos y precios indicados.
   */
  cloneOrder(
    orderId: string,
    payload: {
      lines: { line_id: string; custom_description?: string; unit_price?: number }[];
      notes?: string;
    },
  ): Observable<SalesOrder> {
    return this.http.post<SalesOrder>(`${this.baseUrl}/${orderId}/clone`, payload).pipe(
      catchError(error => this.handleError(error)),
    );
  }

  /**
   * Stock agregado de todos los almacenes de la sucursal (alta MANUAL).
   */
  getProductsSummary(params: SalesOrderProductsSummaryParams): Observable<any> {
    let httpParams = new HttpParams()
      .set('fiscal_configuration_id', params.fiscal_configuration_id)
      .set('billing_branch_id', params.billing_branch_id)
      .set('limit', String(params.limit ?? 100));

    if (params.search?.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.sale_scope) {
      httpParams = httpParams.set('sale_scope', params.sale_scope);
    }

    if (params.only_customer_id != null) {
      httpParams = httpParams.set('only_customer_id', String(params.only_customer_id));
    }

    return this.http.get<any>(`${this.baseUrl}/products-summary`, { params: httpParams })
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  /**
   * Resumen de un solo almacén. Legado / POS; no usar en el modal Crear OV.
   */
  getWarehouseProductsSummary(warehouseId: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/warehouse/${warehouseId}/products-summary`)
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  /**
   * Update existing sales order
   */
  setControlDesk(id: string, enabled: boolean): Observable<SalesOrder> {
    return this.http
      .post<SalesOrder>(`${this.baseUrl}/${id}/control-desk`, { enabled })
      .pipe(catchError((error) => this.handleError(error)));
  }

  updateOrder(id: string, data: Partial<SalesOrderFormData>): Observable<SalesOrder> {
    return this.http.put<SalesOrder>(`${this.baseUrl}/${id}`, data)
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  createLineItem(
    orderId: string,
    body: SalesOrderFormData['line_items'][number]
  ): Observable<SalesOrderDetailPayload> {
    return this.http
      .post<SalesOrderDetailResponse>(`${this.baseUrl}/${orderId}/line-items`, body)
      .pipe(
        map((response) => this.normalizeDetailPayload(response.data)),
        catchError((error) => this.handleError(error))
      );
  }

  patchLineItem(
    orderId: string,
    lineItemId: string,
    body: Partial<SalesOrderFormData['line_items'][number]>
  ): Observable<SalesOrderDetailPayload> {
    return this.http
      .patch<SalesOrderDetailResponse>(
        `${this.baseUrl}/${orderId}/line-items/${lineItemId}`,
        body
      )
      .pipe(
        map((response) => this.normalizeDetailPayload(response.data)),
        catchError((error) => this.handleError(error))
      );
  }

  deleteLineItem(orderId: string, lineItemId: string): Observable<SalesOrderDetailPayload> {
    return this.http
      .delete<SalesOrderDetailResponse>(`${this.baseUrl}/${orderId}/line-items/${lineItemId}`)
      .pipe(
        map((response) => this.normalizeDetailPayload(response.data)),
        catchError((error) => this.handleError(error))
      );
  }

  /**
   * Export sales orders to Excel (headers or line details).
   * Details require created_from and created_to.
   */
  exportOrdersExcel(
    type: SalesOrderExportType,
    filters: SalesOrderExportFilters
  ): Observable<{ blob: Blob; filename: string }> {
    if (type === 'details' && (!filters.created_from || !filters.created_to)) {
      return throwError(() => new Error('Selecciona fecha desde y hasta para exportar el detalle.'));
    }

    let params = new HttpParams();
    const generalStatus = Array.isArray(filters.general_status)
      ? filters.general_status.join(',')
      : filters.general_status;
    const entries: [string, string | number | undefined][] = [
      ['search', filters.search],
      ['general_status', generalStatus],
      ['payment_status', filters.payment_status],
      ['collection_channel', filters.collection_channel],
      ['sales_order_type', filters.sales_order_type],
      ['sale_scope', filters.sale_scope],
      ['fiscal_configuration_id', filters.fiscal_configuration_id],
      ['billing_branch_id', filters.billing_branch_id],
      ['customer_id', filters.customer_id],
      ['customer_razon', filters.customer_razon],
      ['created_from', filters.created_from],
      ['created_to', filters.created_to],
      ['is_credit', filters.is_credit === true ? 'true' : undefined],
      ['invoiced', filters.invoiced == null ? undefined : String(filters.invoiced)],
      ['with_ai', filters.with_ai == null ? undefined : String(filters.with_ai)],
      ['remission', filters.remission ? 'true' : undefined],
      ['document_kind', filters.document_kind],
    ];

    for (const [key, value] of entries) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }

    const path = type === 'headers' ? 'export/excel/headers' : 'export/excel/details';

    return this.http
      .get(`${this.baseUrl}/${path}`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          const filename =
            this.parseFilenameFromDisposition(disposition) ??
            (type === 'headers'
              ? `ventas-cabeceras-${new Date().toISOString().slice(0, 10)}.xlsx`
              : `ventas-detalle-${filters.created_from}_${filters.created_to}.xlsx`);

          return { blob: response.body as Blob, filename };
        }),
        catchError((error) => this.handleBlobError(error))
      );
  }

  private parseFilenameFromDisposition(header?: string): string | null {
    if (!header) {
      return null;
    }
    const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(header);
    if (utfMatch?.[1]) {
      try {
        return decodeURIComponent(utfMatch[1].trim());
      } catch {
        return utfMatch[1].trim();
      }
    }
    const match = /filename="([^"]+)"/i.exec(header) ?? /filename=([^;]+)/i.exec(header);
    return match?.[1]?.trim().replace(/^["']|["']$/g, '') ?? null;
  }

  private handleBlobError(error: HttpErrorResponse): Observable<never> {
    if (error.error instanceof Blob) {
      return from(error.error.text()).pipe(
        switchMap((text) => {
          let message = '';
          try {
            const json = JSON.parse(text) as { message?: string | string[] };
            if (Array.isArray(json.message)) {
              message = json.message.join(', ');
            } else if (typeof json.message === 'string') {
              message = json.message;
            }
          } catch {
            // not JSON
          }

          if (error.status === 400) {
            return throwError(
              () =>
                new Error(
                  message || 'Indica fecha desde y hasta'
                )
            );
          }
          if (error.status === 403) {
            return throwError(() => new Error(message || 'No tienes permiso para exportar'));
          }
          if (error.status === 401) {
            this.router.navigate(['/auth/login']);
            return throwError(() => new Error('Sesión expirada. Por favor, inicia sesión nuevamente.'));
          }

          return throwError(() => new Error(message || 'No se pudo generar el reporte'));
        })
      );
    }

    if (error.status === 400) {
      return throwError(() => new Error(this.extractErrorMessage(error) || 'Indica fecha desde y hasta'));
    }
    if (error.status === 403) {
      return throwError(() => new Error('No tienes permiso para exportar'));
    }

    return this.handleError(error);
  }

  private extractErrorMessage(error: HttpErrorResponse): string {
    const body = error.error;
    if (body && typeof body === 'object') {
      const message = (body as { message?: string | string[] }).message;
      if (Array.isArray(message)) {
        return message.join(', ');
      }
      if (typeof message === 'string' && message.trim()) {
        return message;
      }
    }
    return '';
  }

  setForShipping(
    orderId: string,
    forShipping: boolean,
    extras?: { estimated_delivery_date?: string | null; route_id?: string | null },
  ): Observable<{ for_shipping: boolean }> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${orderId}/for-shipping`, {
        for_shipping: forShipping,
        ...extras,
      })
      .pipe(
        map(() => ({ for_shipping: forShipping })),
        catchError(error => this.handleError(error))
      );
  }

  updateOrderNotes(orderId: string, notes: string | null): Observable<{ notes: string | null }> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${orderId}/notes`, { notes })
      .pipe(
        map((response) => this.parseNotesPatchResponse(response, notes)),
        catchError(error => this.handleError(error))
      );
  }

  updateOrderSeller(
    orderId: string,
    sellerUserId: string
  ): Observable<SalesOrderSellerPatchResult> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${orderId}/seller`, {
        seller_user_id: sellerUserId,
      })
      .pipe(
        map((response) => this.parseSellerPatchResponse(response)),
        catchError((error) => this.handleError(error))
      );
  }

  updateOrderAssignedSeller(
    orderId: string,
    assignedSellerUserId: string
  ): Observable<SalesOrderSellerPatchResult> {
    return this.http
      .patch<unknown>(`${this.baseUrl}/${orderId}/assigned-seller`, {
        assigned_seller_user_id: assignedSellerUserId,
      })
      .pipe(
        map((response) => this.parseSellerPatchResponse(response)),
        catchError((error) => this.handleError(error))
      );
  }

  /**
   * Fulfill (surtir) sales order - triggers FIFO allocation
   */
  fulfillOrder(id: string): Observable<SalesOrder> {
    return this.http.post<SalesOrder>(`${this.baseUrl}/${id}/fulfill`, {})
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  /**
   * Cancela la OV, libera lotes asignados y pasa a Cancelada.
   */
  /** «Reservar ahora»: aparta lo que haya; si alcanza todo, pasa a Reservada y entra a Mesa de Control. */
  holdStock(id: string): Observable<{ folio: string; general_status: string; fully_held: boolean }> {
    return this.http
      .post<{ folio: string; general_status: string; fully_held: boolean }>(`${this.baseUrl}/${id}/hold-stock`, {})
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** El cliente ya no quiere la reposición pendiente: la orden cierra con lo entregado. */
  cancelRedelivery(id: string): Observable<unknown> {
    return this.http
      .post<unknown>(`${this.baseUrl}/${id}/redelivery/cancel`, {})
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Sin factura vigente: baja del total lo que el cliente ya no quiso. */
  applyDeliveryDrops(id: string): Observable<unknown> {
    return this.http
      .post<unknown>(`${this.baseUrl}/${id}/delivery-drops/apply`, {})
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Ventas pone la fecha de entrega (orden por faltante «por definir») y, si se manda, la hora. */
  setDeliveryDate(id: string, date: string, time?: string | null): Observable<{ id: string; expected_delivery_date: string }> {
    return this.http
      .patch<{ id: string; expected_delivery_date: string }>(`${this.baseUrl}/${id}/delivery-date`, {
        expected_delivery_date: date,
        ...(time === undefined ? {} : { expected_delivery_time: time }),
      })
      .pipe(catchError((error) => this.handleError(error)));
  }

  /** Clientes y razones sociales para el filtro «Cliente». */
  searchCustomerOptions(search: string): Observable<CustomerOptions> {
    return this.http
      .get<CustomerOptions & { data?: CustomerOptions }>(`${this.baseUrl}/customer-options`, { params: { search } })
      .pipe(map((response) => response?.data ?? response));
  }

  /** Órdenes por faltante que esperan inventario (`pending_date`: sin fecha de entrega). */
  getWaitingBackorders(): Observable<{ count: number; pending_date: number; items: WaitingBackorder[] }> {
    type Payload = { count?: number; pending_date_count?: number; items?: WaitingBackorder[] };
    return this.http
      .get<Payload & { data?: Payload }>(`${this.baseUrl}/backorders/waiting`)
      .pipe(
        map((raw) => {
          const source = raw?.data ?? raw;
          const items = (source?.items ?? []).map((item) => ({
            ...item,
            delivery_date_pending: !!item.delivery_date_pending && String(item.delivery_date_pending) !== '0',
          }));
          return {
            count: Number(source?.count ?? items.length) || 0,
            pending_date: Number(source?.pending_date_count ?? items.filter((item) => item.delivery_date_pending).length) || 0,
            items,
          };
        }),
        catchError((error) => this.handleError(error)),
      );
  }

  cancelOrder(id: string): Observable<void> {
    return this.http.post<unknown>(`${this.baseUrl}/${id}/cancel`, {}).pipe(
      map(() => undefined),
      catchError((error) => this.handleError(error))
    );
  }

  sendToCollection(id: string): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/${id}/send-to-collection`, {}).pipe(
      catchError((error) => this.handleError(error)),
    );
  }

  withdrawFromCollection(id: string): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/${id}/withdraw-from-collection`, {}).pipe(
      catchError((error) => this.handleError(error)),
    );
  }

  /**
   * Delete order (cancels and releases inventory)
   */
  deleteOrder(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.baseUrl}/${id}`)
      .pipe(
        catchError(error => this.handleError(error))
      );
  }

  /**
   * Reescribe los dos PDFs A4 (DOCUMENTO_ORIGINAL + ENTREGA). No toca el ticket térmico.
   */
  regenerateOriginalPDF(
    orderId: string,
    language: SalesDocumentLanguage,
    keepPrevious = false
  ): Observable<RegenerateSalesDocumentResponse> {
    return this.http.post<RegenerateSalesDocumentResponse>(
      `${this.baseUrl}/${orderId}/regenerate-documento-original`,
      { language, keep_previous: keepPrevious }
    ).pipe(
      tap(() => {
        console.log('[SalesOrder] Original PDF regenerated successfully', { id: orderId, language });
      }),
      catchError(error => {
        console.error('[SalesOrder] Failed to regenerate original PDF', error);
        return this.handleError(error);
      })
    );
  }

  /** PDF de 80 mm con el texto del ticket térmico guardado. */
  downloadTicketPdf(orderId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${orderId}/ticket-recibo/pdf`, {
      responseType: 'blob',
    });
  }

  /** Lee el TICKET / RECIBO guardado (no regenera). */
  getTicketRecibo(orderId: string): Observable<TicketReciboResponse> {
    return this.http.get<unknown>(`${this.baseUrl}/${orderId}/ticket-recibo`).pipe(
      map((response) => normalizeTicketReciboResponse(response, false)),
      catchError((error) => {
        console.error('[SalesOrder] Failed to load ticket/recibo', error);
        return this.handleError(error);
      })
    );
  }

  /** Reimprime el ticket existente en S3 (no borra ni regenera documentos). */
  reprintTicketRecibo(orderId: string): Observable<TicketReciboResponse> {
    return this.http.post<unknown>(`${this.baseUrl}/${orderId}/reprint-ticket-recibo`, {}).pipe(
      map((response) => normalizeTicketReciboResponse(response, false)),
      catchError((error) => {
        console.error('[SalesOrder] Failed to reprint ticket/recibo', error);
        return this.handleError(error);
      })
    );
  }

  /** [TEMP/admin] Borra el ticket anterior y genera uno nuevo en S3. */
  regenerateTicketRecibo(orderId: string): Observable<TicketReciboResponse> {
    return this.http.post<unknown>(`${this.baseUrl}/${orderId}/regenerate-ticket-recibo`, {}).pipe(
      map((response) => normalizeTicketReciboResponse(response, true)),
      catchError((error) => {
        console.error('[SalesOrder] Failed to regenerate ticket/recibo', error);
        return this.handleError(error);
      })
    );
  }

  private parseNotesPatchResponse(response: unknown, fallbackNotes: string | null): { notes: string | null } {
    if (!response || typeof response !== 'object') {
      return { notes: fallbackNotes };
    }

    const body = response as Record<string, unknown>;
    const data = body['data'];
    const header =
      data && typeof data === 'object' && !Array.isArray(data)
        ? (data as Record<string, unknown>)['header']
        : undefined;

    const candidates = [
      body['notes'],
      data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>)['notes'] : undefined,
      header && typeof header === 'object' && !Array.isArray(header)
        ? (header as Record<string, unknown>)['notes']
        : undefined,
    ];

    for (const value of candidates) {
      if (value === null) {
        return { notes: null };
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        return { notes: trimmed ? trimmed : null };
      }
    }

    return { notes: fallbackNotes };
  }

  private parseSellerPatchResponse(response: unknown): SalesOrderSellerPatchResult {
    const body = this.unwrapData(response);
    const header =
      body['header'] && typeof body['header'] === 'object' && !Array.isArray(body['header'])
        ? (body['header'] as Record<string, unknown>)
        : body;

    const result: SalesOrderSellerPatchResult = {};
    if ('seller_user' in header || 'seller_user' in body) {
      result.seller_user = (header['seller_user'] ?? body['seller_user'] ?? null) as SalesOrder['seller_user'];
    }
    if ('assigned_seller_user' in header || 'assigned_seller_user' in body) {
      result.assigned_seller_user = (header['assigned_seller_user'] ?? body['assigned_seller_user'] ?? null) as SalesOrder['assigned_seller_user'];
    }
    return result;
  }

  /**
   * Handle HTTP errors
   */
  private handleError(error: HttpErrorResponse): Observable<never> {
    let errorMessage: string;
    const backendMessage = this.extractErrorMessage(error);

    switch (error.status) {
      case 401:
        this.router.navigate(['/auth/login']);
        errorMessage = 'Sesión expirada. Por favor, inicia sesión nuevamente.';
        break;

      case 403:
        errorMessage = 'No tienes permisos para realizar esta acción';
        break;

      case 400:
        errorMessage = this.mapPaymentErrorMessage(backendMessage) || 'Solicitud inválida';
        break;

      case 404:
        errorMessage = backendMessage || 'Orden o pago no encontrado';
        break;

      case 409:
        errorMessage = backendMessage || 'Stock insuficiente para confirmar la orden';
        break;

      case 422:
        errorMessage = this.extractValidationErrors(error);
        break;

      case 500:
        errorMessage = 'Error del servidor. Por favor, intenta más tarde';
        break;

      case 0:
        errorMessage = 'Error de conexión. Por favor, verifica tu conexión a internet';
        break;

      default:
        errorMessage = backendMessage || 'Ha ocurrido un error inesperado';
    }

    return throwError(() => new Error(errorMessage));
  }

  private mapPaymentErrorMessage(message: string): string {
    if (!message) {
      return '';
    }
    const lower = message.toLowerCase();
    if (
      lower.includes('excede') ||
      lower.includes('exceed') ||
      lower.includes('saldo pendiente') ||
      lower.includes('amount_pending')
    ) {
      return 'El monto excede el saldo pendiente';
    }
    if (
      lower.includes('referencia') ||
      lower.includes('reference') ||
      (lower.includes('transfer') && (lower.includes('required') || lower.includes('obligator')))
    ) {
      return 'Indica la referencia de transferencia';
    }
    if (
      lower.includes('pos_cobranza') ||
      lower.includes('cobranza pos') ||
      (lower.includes('cobranza') && lower.includes('eliminar'))
    ) {
      return 'No se puede eliminar un pago de POS Caja';
    }
    return message;
  }

  /**
   * Extract validation errors from response
   */
  private extractValidationErrors(error: HttpErrorResponse): string {
    if (error.error?.errors) {
      const errors = Object.values(error.error.errors).flat();
      return errors.join(', ');
    }
    return 'Error de validación. Por favor, verifica los datos ingresados.';
  }
}
