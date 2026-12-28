import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AccountingPaginatedResponse,
  AccountingPeriod,
  AccountingPeriodQuery,
  AccountsPayableListSummary,
  AccountsPayableOrderRow,
  AccountsPayableVendorDetail,
  AccountsPayableVendorRow,
  PayableCurrencyView,
  AverageCostReportRow,
  AverageCostReportSummary,
  AccountingDailyShiftRow,
  CollectionCustomerType,
  CollectionTerminalSummary,
  PosCollectionPaymentMethodKey,
  PosCollectionPaymentMethodTotal,
  PosCollectionPaymentMethodTotals,
  PosCollectionsPage,
  PosCollectionsSummary,
  PosCollectionRow,
  PosDaySummary,
  PosEnteredOrder,
  PosOpenDailyShiftSummary,
  PosSummaryResponse,
  PosTerminalSaleRow,
  PosTerminalType,
  SalesTerminalSummary,
} from '../models/accounting.model';
import { PosDailyShiftDetail, normalizeDailyShiftDetail } from '../../pos/models/pos-daily-shift.model';
import {
  GlobalInvoiceCard,
  GlobalInvoiceOrderRow,
  GlobalInvoicePage,
  GlobalInvoicePaymentLine,
} from '../models/global-invoice.model';

@Injectable({ providedIn: 'root' })
export class AccountingService {
  private readonly api = `${environment.api}/tenant/accounting`;

  constructor(private http: HttpClient) {}

  getPosSummary(query: AccountingPeriodQuery): Observable<PosSummaryResponse> {
    return this.http
      .get<unknown>(`${this.api}/pos-summary`, { params: this.buildPeriodParams(query) })
      .pipe(map((raw) => this.parsePosSummary(raw)));
  }

  getPosTerminalSales(
    terminalUserId: string,
    query: AccountingPeriodQuery,
    page = 1,
    limit = 20
  ): Observable<AccountingPaginatedResponse<PosTerminalSaleRow>> {
    const params = this.buildPeriodParams(query)
      .set('page', String(page))
      .set('limit', String(limit));

    return this.http
      .get<unknown>(`${this.api}/pos-terminals/${terminalUserId}/sales`, { params })
      .pipe(map((raw) => this.parsePaginated<PosTerminalSaleRow>(raw)));
  }

  getPosCollections(
    query: AccountingPeriodQuery,
    customerType: CollectionCustomerType = 'all',
    page = 1,
    limit = 20,
    search?: string,
    paymentMethod?: PosCollectionPaymentMethodKey | null,
    creditOnly = false,
    creditScope?: 'paid' | null,
    forShipping = false
  ): Observable<PosCollectionsPage> {
    let params = this.buildPeriodParams(query)
      .set('customer_type', customerType)
      .set('page', String(page))
      .set('limit', String(limit));
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }
    if (paymentMethod && (creditScope === 'paid' || !creditOnly)) {
      params = params.set('payment_method', paymentMethod);
    }
    if (creditOnly) {
      params = params.set('credit_only', 'true');
    }
    if (creditScope === 'paid') {
      params = params.set('credit_scope', 'paid');
    }
    if (forShipping) {
      params = params.set('for_shipping', 'true');
    }

    return this.http.get<unknown>(`${this.api}/pos-collections`, { params }).pipe(
      map((raw) => {
        const pageResult = this.parsePaginated<PosCollectionRow, PosCollectionsSummary>(raw);
        const body = this.asRecord(raw);
        const summary = this.parsePosCollectionsSummary(
          pageResult.summary,
          pageResult.total
        );
        return {
          ...pageResult,
          summary,
          filtered_amount: Number(body['filtered_amount'] ?? summary.amount_collected ?? 0),
          filters_applied: this.parseFiltersApplied(body['filters_applied']),
        };
      })
    );
  }

  exportPosCollectionsExcel(
    query: AccountingPeriodQuery,
    customerType: CollectionCustomerType = 'all',
    search?: string,
    paymentMethod?: PosCollectionPaymentMethodKey | null,
    creditOnly = false,
    creditScope?: 'paid' | null,
    forShipping = false
  ): Observable<{ blob: Blob; filename: string }> {
    let params = this.buildPeriodParams(query).set('customer_type', customerType);
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }
    if (paymentMethod && (creditScope === 'paid' || !creditOnly)) {
      params = params.set('payment_method', paymentMethod);
    }
    if (creditOnly) {
      params = params.set('credit_only', 'true');
    }
    if (creditScope === 'paid') {
      params = params.set('credit_scope', 'paid');
    }
    if (forShipping) {
      params = params.set('for_shipping', 'true');
    }

    return this.http
      .get(`${this.api}/pos-collections/export/excel`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          return {
            blob: response.body as Blob,
            filename:
              this.parseFilenameFromDisposition(disposition) ??
              `cobranza-pos-${new Date().toISOString().slice(0, 10)}.xlsx`,
          };
        }),
        catchError((error: HttpErrorResponse) => {
          const fallback = 'No se pudo descargar el Excel';
          if (error.error instanceof Blob) {
            return throwError(() => new Error(fallback));
          }
          return throwError(() => new Error(fallback));
        })
      );
  }

  getPosDailyShifts(query: AccountingPeriodQuery): Observable<AccountingDailyShiftRow[]> {
    return this.http
      .get<unknown>(`${this.api}/pos-daily-shifts`, { params: this.buildPeriodParams(query) })
      .pipe(map((raw) => this.asArray<AccountingDailyShiftRow>(this.asRecord(raw)['data'])));
  }

  getPosDailyShift(id: string): Observable<PosDailyShiftDetail> {
    return this.http.get<unknown>(`${this.api}/pos-daily-shifts/${id}`).pipe(
      map((raw) => {
        const body = this.asRecord(raw);
        const shift = normalizeDailyShiftDetail(body['daily_shift'] ?? body['data'] ?? body);
        if (!shift) {
          throw new Error('No se pudo cargar el corte');
        }
        return shift;
      })
    );
  }

  getAccountsPayable(
    search: string | undefined,
    page = 1,
    limit = 20,
    currency: PayableCurrencyView = 'all',
    period?: AccountingPeriod,
    dateFrom?: string,
    dateTo?: string,
    fiscalConfigurationId?: string,
  ): Observable<AccountingPaginatedResponse<AccountsPayableVendorRow, AccountsPayableListSummary>> {
    let params = new HttpParams()
      .set('page', String(page))
      .set('limit', String(limit))
      .set('currency', currency);
    params = this.withPayablePeriod(params, period, dateFrom, dateTo);
    if (fiscalConfigurationId) {
      params = params.set('fiscal_configuration_id', fiscalConfigurationId);
    }
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<unknown>(`${this.api}/accounts-payable`, { params }).pipe(
      map((raw) => {
        const parsed = this.parsePaginated<AccountsPayableVendorRow, AccountsPayableListSummary>(raw);
        return {
          ...parsed,
          data: parsed.data.map((row) => this.normalizePayableRow(row)),
          summary: this.normalizePayableSummary(parsed.summary),
        };
      })
    );
  }

  exportAccountsPayableExcel(
    search: string | undefined,
    currency: PayableCurrencyView,
    period?: AccountingPeriod,
    dateFrom?: string,
    dateTo?: string,
    fiscalConfigurationId?: string,
  ): Observable<{ blob: Blob; filename: string }> {
    let params = new HttpParams().set('currency', currency);
    params = this.withPayablePeriod(params, period, dateFrom, dateTo);
    if (fiscalConfigurationId) {
      params = params.set('fiscal_configuration_id', fiscalConfigurationId);
    }
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }

    const fallbackName =
      currency === 'all'
        ? `cuentas-por-pagar-${new Date().toISOString().slice(0, 10)}.xlsx`
        : `cuentas-por-pagar-${currency}-${new Date().toISOString().slice(0, 10)}.xlsx`;

    return this.http
      .get(`${this.api}/accounts-payable/export/excel`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          return {
            blob: response.body as Blob,
            filename: this.parseFilenameFromDisposition(disposition) ?? fallbackName,
          };
        }),
        catchError(() => throwError(() => new Error('No se pudo descargar el Excel')))
      );
  }

  getAccountsPayableVendorDetail(
    vendorId: string,
    period?: AccountingPeriod,
    dateFrom?: string,
    dateTo?: string,
    fiscalConfigurationId?: string,
  ): Observable<AccountsPayableVendorDetail> {
    let params = this.withPayablePeriod(new HttpParams(), period, dateFrom, dateTo);
    if (fiscalConfigurationId) {
      params = params.set('fiscal_configuration_id', fiscalConfigurationId);
    }
    return this.http
      .get<unknown>(`${this.api}/accounts-payable/vendors/${vendorId}`, { params })
      .pipe(map((raw) => this.parsePayableVendorDetail(raw, vendorId)));
  }

  private withPayablePeriod(
    params: HttpParams,
    period?: AccountingPeriod,
    dateFrom?: string,
    dateTo?: string,
  ): HttpParams {
    if (!period) return params;
    let next = params.set('period', period);
    if (period === 'range') {
      if (dateFrom) next = next.set('date_from', dateFrom);
      if (dateTo) next = next.set('date_to', dateTo);
    }
    return next;
  }

  getAverageCostReport(
    query: AccountingPeriodQuery,
    search: string | undefined,
    page = 1,
    limit = 20
  ): Observable<AccountingPaginatedResponse<AverageCostReportRow, AverageCostReportSummary>> {
    let params = this.buildPeriodParams(query).set('page', String(page)).set('limit', String(limit));
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<unknown>(`${this.api}/average-cost-report`, { params }).pipe(
      map((raw) => {
        const parsed = this.parsePaginated<AverageCostReportRow, AverageCostReportSummary>(raw);
        return {
          ...parsed,
          data: parsed.data.map((row) => this.normalizeAverageCostRow(row)),
          summary: this.normalizeAverageCostSummary(parsed.summary),
        };
      })
    );
  }

  exportAverageCostReportExcel(
    query: AccountingPeriodQuery,
    search?: string
  ): Observable<{ blob: Blob; filename: string }> {
    let params = this.buildPeriodParams(query);
    if (search?.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http
      .get(`${this.api}/average-cost-report/export/excel`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          return {
            blob: response.body as Blob,
            filename:
              this.parseFilenameFromDisposition(disposition) ??
              `rep-ventas-costo-promedio-${new Date().toISOString().slice(0, 10)}.xlsx`,
          };
        }),
        catchError(() => throwError(() => new Error('No se pudo descargar el Excel')))
      );
  }

  getGlobalInvoices(month: string, billingBranchId?: string): Observable<GlobalInvoicePage> {
    let params = new HttpParams().set('month', month);
    if (billingBranchId) {
      params = params.set('billing_branch_id', billingBranchId);
    }
    return this.http
      .get<unknown>(`${this.api}/global-invoices`, { params })
      .pipe(map((raw) => this.parseGlobalInvoicePage(raw)));
  }

  generateGlobalInvoice(body: {
    month: string;
    billing_branch_id: string;
    order_ids: string[];
    environment: 'demo' | 'production';
  }): Observable<GlobalInvoicePage> {
    return this.http
      .post<unknown>(`${this.api}/global-invoices`, body)
      .pipe(map((raw) => this.parseGlobalInvoicePage(raw)));
  }

  cancelGlobalInvoice(id: string): Observable<GlobalInvoicePage> {
    return this.http
      .post<unknown>(`${this.api}/global-invoices/${id}/cancel`, {})
      .pipe(map((raw) => this.parseGlobalInvoicePage(raw)));
  }

  getElectronicInvoicePdfUrl(invoiceId: string): Observable<string> {
    return this.http.get<unknown>(`${environment.api}/tenant/electronic-invoices/${invoiceId}/pdf`).pipe(
      map((raw) => {
        const body = this.asRecord(raw);
        const nested = this.asRecord(body['data']);
        return (
          String(body['signedUrl'] || body['signed_url'] || nested['signedUrl'] || nested['signed_url'] || '')
        );
      }),
    );
  }

  private parseGlobalInvoicePage(raw: unknown): GlobalInvoicePage {
    const body = this.asRecord(raw);
    const source = body['orders'] || body['branches'] ? body : this.asRecord(body['data']);
    const orders = this.asArray<Record<string, unknown>>(source['orders']).map((row) =>
      this.parseGlobalInvoiceOrder(row),
    );
    return {
      month: String(source['month'] ?? ''),
      period_label: String(source['period_label'] ?? ''),
      branches: this.asArray<Record<string, unknown>>(source['branches']).map((row) => ({
        id: String(row['id'] ?? ''),
        label: String(row['label'] ?? ''),
        fiscal_configuration_id: String(row['fiscal_configuration_id'] ?? ''),
      })),
      billing_branch_id: source['billing_branch_id'] ? String(source['billing_branch_id']) : null,
      fiscal_configuration_id: source['fiscal_configuration_id']
        ? String(source['fiscal_configuration_id'])
        : null,
      invoice: this.parseGlobalInvoiceCard(source['invoice']),
      cancelled_invoice: this.parseGlobalInvoiceCard(source['cancelled_invoice']),
      orders,
      orders_count: Number(source['orders_count'] ?? orders.length) || 0,
      orders_total: source['orders_total'] == null ? null : Number(source['orders_total']) || 0,
      currency: source['currency'] ? String(source['currency']) : null,
      can_generate: source['can_generate'] === true,
      blocked_reason: source['blocked_reason'] ? String(source['blocked_reason']) : null,
      policy: this.parseGlobalInvoicePolicy(source['policy']),
    };
  }

  private parseGlobalInvoicePolicy(raw: unknown): GlobalInvoicePage['policy'] {
    if (!raw || typeof raw !== 'object') return null;
    const row = raw as Record<string, unknown>;
    const hour = row['hour'] == null || row['hour'] === '' ? null : Number(row['hour']);
    return {
      auto_enabled: row['auto_enabled'] === true,
      block_after_month: row['block_after_month'] === true,
      hour: hour != null && Number.isInteger(hour) ? hour : null,
      timezone: String(row['timezone'] || 'America/Tijuana'),
      timezone_label: String(row['timezone_label'] || 'Tijuana'),
      calendar_month: String(row['calendar_month'] || ''),
    };
  }

  private parseGlobalInvoiceCard(raw: unknown): GlobalInvoiceCard | null {
    if (!raw || typeof raw !== 'object') return null;
    const row = raw as Record<string, unknown>;
    const status = String(row['status'] ?? '');
    if (status !== 'pending' && status !== 'active' && status !== 'cancelled') return null;
    return {
      id: String(row['id'] ?? ''),
      status,
      electronic_invoice_id: row['electronic_invoice_id'] ? String(row['electronic_invoice_id']) : null,
      series: row['series'] ? String(row['series']) : null,
      folio: row['folio'] ? String(row['folio']) : null,
      uuid: row['uuid'] ? String(row['uuid']) : null,
      subtotal: Number(row['subtotal']) || 0,
      total: Number(row['total']) || 0,
      currency: String(row['currency'] || 'MXN'),
      stamp_status: row['stamp_status'] ? String(row['stamp_status']) : null,
      sat_status: row['sat_status'] ? String(row['sat_status']) : null,
      can_cancel: row['can_cancel'] === true,
      process_folio: row['process_folio'] ? String(row['process_folio']) : null,
    };
  }

  private parseGlobalInvoiceOrder(row: Record<string, unknown>): GlobalInvoiceOrderRow {
    return {
      id: String(row['id'] ?? ''),
      folio: String(row['folio'] ?? ''),
      created_at: String(row['created_at'] ?? ''),
      customer_name: String(row['customer_name'] ?? ''),
      company_name: row['company_name'] ? String(row['company_name']) : null,
      branch_label: row['branch_label'] ? String(row['branch_label']) : null,
      general_status: String(row['general_status'] ?? ''),
      payment_status: String(row['payment_status'] ?? ''),
      currency: String(row['currency'] || 'MXN'),
      subtotal: Number(row['subtotal']) || 0,
      iva_total: Number(row['iva_total']) || 0,
      ieps_total: Number(row['ieps_total']) || 0,
      discount_total: Number(row['discount_total']) || 0,
      total: Number(row['total']) || 0,
      payment_method: row['payment_method'] ? String(row['payment_method']) : null,
      payment_method_label: row['payment_method_label'] ? String(row['payment_method_label']) : null,
      payment_breakdown_label: row['payment_breakdown_label']
        ? String(row['payment_breakdown_label'])
        : null,
      payment_lines: this.asArray<Record<string, unknown>>(row['payment_lines']).map(
        (line): GlobalInvoicePaymentLine => ({
          method: String(line['method'] ?? ''),
          label: String(line['label'] ?? ''),
          amount_mxn: Number(line['amount_mxn']) || 0,
          amount_usd: Number(line['amount_usd']) || 0,
        }),
      ),
    };
  }

  private buildPeriodParams(query: AccountingPeriodQuery): HttpParams {
    let params = new HttpParams().set('period', query.period);

    if (query.billing_branch_id) {
      params = params.set('billing_branch_id', query.billing_branch_id);
    }
    if (query.period === 'range') {
      if (query.date_from) params = params.set('date_from', query.date_from);
      if (query.date_to) params = params.set('date_to', query.date_to);
    }
    if (query.date_basis) {
      params = params.set('date_basis', query.date_basis);
    }

    return params;
  }

  private parseFiltersApplied(raw: unknown): PosCollectionsPage['filters_applied'] {
    const filters = this.asRecord(raw);
    const period = filters['period'];
    return {
      billing_branch_id: (filters['billing_branch_id'] as string | null) ?? null,
      period: period === 'today' || period === 'week' || period === 'month' || period === 'range' ? period : 'month',
      date_from: filters['date_from'] != null ? String(filters['date_from']).slice(0, 10) : null,
      date_to: filters['date_to'] != null ? String(filters['date_to']).slice(0, 10) : null,
      date_basis: filters['date_basis'] === 'collected' ? 'collected' : 'shift',
    };
  }

  /** pos-summary: sales_terminals y collection_terminal en la raíz (no dentro de data). */
  private parsePosSummary(raw: unknown): PosSummaryResponse {
    const body = this.asRecord(raw);
    const source = this.hasPosSummaryShape(body) ? body : this.asRecord(body['data']);

    const collection = this.parseCollectionTerminal(source['collection_terminal']);
    const enteredOrders = this.asArray<unknown>(source['entered_orders']).map((row) =>
      this.parseEnteredOrder(row)
    );

    return {
      filters_applied: (source['filters_applied'] ?? {}) as PosSummaryResponse['filters_applied'],
      summary: this.parseDaySummary(source['summary'], enteredOrders, collection),
      entered_orders: enteredOrders,
      sales_terminals: this.asArray<unknown>(source['sales_terminals']).map((row) =>
        this.parseSalesTerminal(row)
      ),
      collection_terminal: collection,
    };
  }

  private parseDaySummary(
    raw: unknown,
    orders: PosEnteredOrder[],
    collection: CollectionTerminalSummary | null
  ): PosDaySummary {
    const summary = this.asRecord(raw);
    const pending = orders.filter((order) => order.payment_status === 'Pendiente');
    const shipping = orders.filter((order) => this.isShippingFlag(order.for_shipping));
    const shippingPending = shipping.filter((order) => order.payment_status === 'Pendiente');
    const amountEntered = orders.reduce((sum, order) => sum + order.total, 0);
    const amountPending = pending.reduce((sum, order) => sum + order.total, 0);
    const amountShipping = shipping.reduce((sum, order) => sum + order.total, 0);

    return {
      orders_entered: Number(summary['orders_entered'] ?? orders.length),
      amount_entered: Number(summary['amount_entered'] ?? amountEntered),
      orders_collected: Number(summary['orders_collected'] ?? collection?.orders_collected ?? 0),
      amount_collected: Number(summary['amount_collected'] ?? collection?.amount_collected ?? 0),
      orders_pending: Number(summary['orders_pending'] ?? pending.length),
      amount_pending: Number(summary['amount_pending'] ?? amountPending),
      orders_for_shipping: Number(summary['orders_for_shipping'] ?? shipping.length),
      amount_for_shipping: Number(summary['amount_for_shipping'] ?? amountShipping),
      orders_for_shipping_pending: Number(
        summary['orders_for_shipping_pending'] ?? shippingPending.length,
      ),
    };
  }

  private parseEnteredOrder(raw: unknown): PosEnteredOrder {
    const row = this.asRecord(raw);
    return {
      id: String(row['id'] ?? ''),
      folio: (row['folio'] as string | null) ?? null,
      created_at: String(row['created_at'] ?? ''),
      total: Number(row['total'] ?? 0),
      payment_status: (row['payment_status'] as string | null) ?? null,
      channel: row['channel'] === 'branch' ? 'branch' : row['channel'] === 'caja' ? 'caja' : null,
      terminal_name: (row['terminal_name'] as string | null) ?? null,
      customer_display_name: (row['customer_display_name'] as string | null) ?? null,
      amount_collected: Number(row['amount_collected'] ?? 0),
      for_shipping: this.isShippingFlag(row['for_shipping']),
      invoice_id: row['invoice_id'] ? String(row['invoice_id']) : null,
    };
  }

  private isShippingFlag(value: unknown): boolean {
    return value === true || value === 1 || value === '1';
  }

  private parseSalesTerminal(raw: unknown): SalesTerminalSummary {
    const row = this.asRecord(raw);
    const terminalType = this.parseTerminalType(row['terminal_type']);

    return {
      terminal_user_id: String(row['terminal_user_id'] ?? ''),
      terminal_name: String(row['terminal_name'] ?? ''),
      terminal_type: terminalType,
      sales_count: Number(row['sales_count'] ?? 0),
      amount_sold: Number(row['amount_sold'] ?? 0),
      orders_collected:
        row['orders_collected'] != null ? Number(row['orders_collected']) : undefined,
      amount_collected:
        row['amount_collected'] != null ? Number(row['amount_collected']) : undefined,
      daily_shifts_count: Number(row['daily_shifts_count'] ?? 0),
      partial_shifts_count: Number(row['partial_shifts_count'] ?? 0),
      open_daily_shift: this.parseOpenDailyShift(row['open_daily_shift']),
    };
  }

  private parseCollectionTerminal(raw: unknown): CollectionTerminalSummary | null {
    if (!raw || typeof raw !== 'object') {
      return null;
    }

    const c = this.asRecord(raw);
    return {
      terminal_user_id: (c['terminal_user_id'] as string | null) ?? null,
      terminal_name: (c['terminal_name'] as string | null) ?? null,
      orders_collected: Number(c['orders_collected'] ?? 0),
      amount_collected: Number(c['amount_collected'] ?? 0),
      walk_in_count: Number(c['walk_in_count'] ?? 0),
      invoiced_count: Number(c['invoiced_count'] ?? 0),
      credit_count: Number(c['credit_count'] ?? 0),
      daily_shifts_count: Number(c['daily_shifts_count'] ?? 0),
      partial_shifts_count: Number(c['partial_shifts_count'] ?? 0),
      open_daily_shift: this.parseOpenDailyShift(c['open_daily_shift']),
    };
  }

  private parseOpenDailyShift(raw: unknown): PosOpenDailyShiftSummary | null {
    if (!raw || typeof raw !== 'object') {
      return null;
    }

    const shift = this.asRecord(raw);
    if (!shift['id']) {
      return null;
    }

    return {
      id: String(shift['id']),
      shift_date: String(shift['shift_date'] ?? '').slice(0, 10),
      status: String(shift['status'] ?? ''),
      partial_shifts_count:
        shift['partial_shifts_count'] != null
          ? Number(shift['partial_shifts_count'])
          : undefined,
    };
  }

  private parseTerminalType(raw: unknown): PosTerminalType {
    return raw === 'COBRANZA' ? 'COBRANZA' : 'VENTAS';
  }

  private parsePosCollectionsSummary(
    raw: PosCollectionsSummary | undefined,
    fallbackOrders: number
  ): PosCollectionsSummary {
    const body = this.asRecord(raw);
    const methods = this.asRecord(body['by_payment_method']);
    return {
      orders_collected: Number(body['orders_collected'] ?? fallbackOrders ?? 0),
      amount_collected: Number(body['amount_collected'] ?? 0),
      walk_in_count: Number(body['walk_in_count'] ?? 0),
      invoiced_count: Number(body['invoiced_count'] ?? 0),
      shipping_count: Number(body['shipping_count'] ?? 0),
      shipping_amount: Number(body['shipping_amount'] ?? 0),
      by_payment_method: this.parsePaymentMethodTotals(methods),
    };
  }

  private parsePaymentMethodTotals(raw: Record<string, unknown>): PosCollectionPaymentMethodTotals {
    const keys: PosCollectionPaymentMethodKey[] = ['cash', 'transfer', 'card', 'check', 'credit'];
    const empty: PosCollectionPaymentMethodTotal = { orders: 0, amount: 0 };
    return keys.reduce((acc, key) => {
      const row = this.asRecord(raw[key]);
      acc[key] = {
        orders: Number(row['orders'] ?? 0),
        amount: Number(row['amount'] ?? 0),
      };
      return acc;
    }, {
      cash: empty,
      transfer: { ...empty },
      card: { ...empty },
      check: { ...empty },
      credit: { ...empty },
    });
  }

  /** Listas paginadas: data[], total, page, summary en la raíz. */
  private parsePaginated<T, S = undefined>(raw: unknown): AccountingPaginatedResponse<T, S> {
    const body = this.asRecord(raw);
    const rows = this.asArray<T>(body['data']);

    return {
      data: rows,
      page: Number(body['page'] ?? 1),
      limit: Number(body['limit'] ?? (rows.length || 20)),
      total: Number(body['total'] ?? rows.length),
      totalPages: body['totalPages'] != null ? Number(body['totalPages']) : undefined,
      summary: (body['summary'] as S) ?? undefined,
    };
  }

  /** CxP detalle: response.vendor + response.orders[] */
  private parsePayableVendorDetail(raw: unknown, vendorId: string): AccountsPayableVendorDetail {
    const body = this.asRecord(raw);
    const vendor = this.asRecord(body['vendor']);
    const orders = this.asArray<AccountsPayableOrderRow>(body['orders']);

    return {
      vendor_id: String(vendor['vendor_id'] ?? vendor['id'] ?? vendorId),
      vendor_name: (vendor['company_name'] || vendor['vendor_name'] || vendor['name']) as string | undefined,
      razon_social: vendor['razon_social'] as string | undefined,
      company_name: vendor['company_name'] as string | undefined,
      amount_pending: Number(vendor['amount_pending'] ?? body['amount_pending'] ?? 0),
      pending_order_count: Number(
        vendor['pending_order_count'] ?? body['pending_order_count'] ?? orders.length
      ),
      orders,
    };
  }

  private hasPosSummaryShape(obj: Record<string, unknown>): boolean {
    return 'sales_terminals' in obj || 'collection_terminal' in obj;
  }

  private asRecord(raw: unknown): Record<string, unknown> {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw as Record<string, unknown>;
    }
    return {};
  }

  private asArray<T>(raw: unknown): T[] {
    return Array.isArray(raw) ? (raw as T[]) : [];
  }

  private normalizePayableRow(raw: AccountsPayableVendorRow): AccountsPayableVendorRow {
    const amountMxn = Number(raw.amount_pending_mxn ?? raw.amount_pending ?? 0);
    const amountUsd = Number(raw.amount_pending_usd ?? 0);
    const ordersMxn = Number(raw.pending_order_count_mxn ?? raw.pending_order_count ?? 0);
    const ordersUsd = Number(raw.pending_order_count_usd ?? 0);

    return {
      ...raw,
      amount_pending_mxn: Number.isFinite(amountMxn) ? amountMxn : 0,
      amount_pending_usd: Number.isFinite(amountUsd) ? amountUsd : 0,
      pending_order_count_mxn: Number.isFinite(ordersMxn) ? ordersMxn : 0,
      pending_order_count_usd: Number.isFinite(ordersUsd) ? ordersUsd : 0,
      progress_percentage_mxn: Number(raw.progress_percentage_mxn ?? raw.progress_percentage ?? 0) || 0,
      progress_percentage_usd: Number(raw.progress_percentage_usd ?? 0) || 0,
      amount_pending_total_mxn: this.optionalMoney(raw.amount_pending_total_mxn),
      credit_balance_mxn: Number(raw.credit_balance_mxn ?? 0) || 0,
      credit_balance_usd: Number(raw.credit_balance_usd ?? 0) || 0,
    };
  }

  private normalizeAverageCostRow(raw: AverageCostReportRow): AverageCostReportRow {
    return {
      ...raw,
      sales_order_id: raw.sales_order_id ?? null,
      quotation_id: raw.quotation_id ?? null,
      customer_name: raw.customer_name || '—',
      document: raw.document || '—',
      date: String(raw.date || '').slice(0, 10),
      type_code: Number(raw.type_code) || 0,
      type_label: raw.type_label || '',
      status_code: Number(raw.status_code) || 0,
      status_label: raw.status_label || '',
      amount: Number(raw.amount) || 0,
      discount: Number(raw.discount) || 0,
      tax: Number(raw.tax) || 0,
      sale_total: Number(raw.sale_total) || 0,
      cost_total: Number(raw.cost_total) || 0,
      margin_amount: Number(raw.margin_amount) || 0,
      margin_percent: this.optionalPercent(raw.margin_percent),
      source_currency: String(raw.source_currency || raw.currency || 'MXN').toUpperCase(),
      exchange_rate: this.optionalRate(raw.exchange_rate),
      currency: raw.currency || 'MXN',
      reversal: raw.reversal === true,
    };
  }

  private normalizeAverageCostSummary(
    raw: AverageCostReportSummary | undefined
  ): AverageCostReportSummary | undefined {
    if (!raw) return raw;
    return {
      document_count: Number(raw.document_count ?? 0) || 0,
      amount: Number(raw.amount ?? 0) || 0,
      discount: Number(raw.discount ?? 0) || 0,
      tax: Number(raw.tax ?? 0) || 0,
      sale_total: Number(raw.sale_total ?? 0) || 0,
      cost_total: Number(raw.cost_total ?? 0) || 0,
      profit: Number(raw.profit ?? 0) || 0,
      margin_percent: this.optionalPercent(raw.margin_percent),
      has_foreign_currency: raw.has_foreign_currency === true,
      date_from: raw.date_from,
      date_to: raw.date_to,
      branch_label: raw.branch_label,
    };
  }

  private normalizePayableSummary(
    raw: AccountsPayableListSummary | undefined
  ): AccountsPayableListSummary | undefined {
    if (!raw) return raw;
    return {
      ...raw,
      total_vendors: Number(raw.total_vendors ?? 0),
      total_amount_pending_mxn: Number(raw.total_amount_pending_mxn ?? raw.total_amount_pending ?? 0),
      total_amount_pending_usd: Number(raw.total_amount_pending_usd ?? 0),
      total_pending_orders_mxn: Number(raw.total_pending_orders_mxn ?? 0),
      total_pending_orders_usd: Number(raw.total_pending_orders_usd ?? 0),
      exchange_rate: this.optionalMoney(raw.exchange_rate),
      exchange_rate_date: raw.exchange_rate_date ?? null,
      total_amount_pending_total_mxn: this.optionalMoney(raw.total_amount_pending_total_mxn),
      total_credit_balance_mxn: Number(raw.total_credit_balance_mxn ?? 0) || 0,
      total_credit_balance_usd: Number(raw.total_credit_balance_usd ?? 0) || 0,
    };
  }

  private optionalRate(value: unknown): number | null {
    if (value == null || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  private optionalPercent(value: unknown): number | null {
    if (value == null || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private optionalMoney(value: number | null | undefined): number | null {
    if (value == null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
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
}
