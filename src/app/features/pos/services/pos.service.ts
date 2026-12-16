import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { GlobalDiscount } from '../../global-discounts/models/global-discount.model';
import { POSCart, POSCartItem, PosCajaQueueTicket, PosSaleInProgress } from '../models/pos.model';
import { PosApplicableDiscount } from '../models/pos-inventory-summary.model';
import { previewLineDiscount, previewGlobalDiscount, previewPriceDiscount, normalizePriceDiscountPercent } from '../utils/pos-discount.util';
import {
  CurrentDailyShiftResponse,
  PosDailyShiftDetail,
  OpenDailyShiftResponse,
  PosDailyShiftListItem,
  PosDailyShiftListResponse,
  ValidateCashierCodeResponse,
  ValidateSellerCodeResponse,
  normalizeDailyShiftDetail,
  parseUnclosedShiftAlert,
  dailyShiftIsOpen,
  unclosedAlertFromShift,
} from '../models/pos-daily-shift.model';
import { SalesOrder, SalesOrderFormData } from '../../sales-orders/models/sales-order.model';
import { Quotation } from '../../quotations/models/quotation.model';
import { environment } from '../../../../environments/environment';
import { CollectSalePayload } from '../utils/pos-collect.util';
import {
  CollectedSalesResponse,
  normalizeCollectedSalesResponse,
} from '../models/pos-collected-sales.model';
import {
  PosInventorySummaryResponse,
  normalizePosInventorySummary,
} from '../models/pos-inventory-summary.model';
import {
  PosBranchStockResponse,
  normalizePosBranchStock,
} from '../models/pos-branch-stock.model';
import {
  CollectSaleResponse,
  PosSaleReceipt,
  normalizeCollectSaleResponse,
  normalizePosSaleReceipt,
} from '../models/pos-receipt.model';

export interface PosCajaRecallNotice {
  type: 'arrived' | 'recalled';
  id: string;
  kind: 'sale' | 'advance';
  folio: string;
  recalled_by_name?: string;
}

export interface PosSessionInventoryParams {
  search?: string;
  warehouse_id?: string;
  only_available?: boolean;
  page?: number;
  limit?: number;
}

/** Corte de venta directa (botón Cortes del POS Ventas). Fechas tal como vienen de la base (UTC). */
export interface DirectSaleCorte {
  id: string;
  number: number;
  status: 'open' | 'closed' | string;
  shift_date: string;
  opened_at: string;
  closed_at: string | null;
  sales_count: number;
  total: number;
}

@Injectable({
  providedIn: 'root'
})
export class POSService {
  private readonly auth = inject(AuthService);
  private readonly API_URL = `${environment.api}/tenant/pos`;
  private readonly POS_SESSIONS_URL = `${environment.api}/tenant/pos-sessions`;
  private readonly INVENTORY_URL = `${environment.api}/tenant/inventory`;
  private readonly SALES_ORDERS_URL = `${environment.api}/tenant/sales-orders`;
  
  private cartState = signal<POSCart>({
    items: [],
    total_gross_subtotal: 0,
    total_discount: 0,
    total_price_discount: 0,
    total_subtotal: 0,
    total_iva: 0,
    total_ieps: 0,
    global_discount_id: null,
    selected_global_discount: null,
    global_discount_amount: 0,
    grand_total: 0
  });

  cart = this.cartState.asReadonly();

  constructor(private http: HttpClient) {}

  /**
   * Add item to cart
   */
  addItem(item: POSCartItem): void {
    const currentCart = this.cartState();
    const existingItemIndex = currentCart.items.findIndex(
      (i) =>
        i.product_id === item.product_id &&
        i.product_uom_id === item.product_uom_id &&
        (i.product_discount_id ?? null) === (item.product_discount_id ?? null) &&
        (i.measure ?? null) === (item.measure ?? null)
    );

    let updatedItems: POSCartItem[];
    
    if (existingItemIndex >= 0) {
      // Update existing item quantity
      updatedItems = currentCart.items.map((i, index) => {
        if (index === existingItemIndex) {
          const newQuantity = i.quantity + item.quantity;
          return this.recalculateItem({
            ...i,
            quantity: newQuantity,
            without_inventory: Boolean(i.without_inventory || item.without_inventory),
          });
        }
        return i;
      });
    } else {
      // Add new item. Una medida nueva de un producto por medida va junto a sus otras
      // medidas, para que el carrito las muestre agrupadas bajo el producto.
      const lastSibling = item.measure
        ? currentCart.items.reduce(
            (last, i, index) => (i.measure && i.product_id === item.product_id ? index : last),
            -1,
          )
        : -1;
      updatedItems = lastSibling >= 0
        ? [...currentCart.items.slice(0, lastSibling + 1), item, ...currentCart.items.slice(lastSibling + 1)]
        : [...currentCart.items, item];
    }

    this.updateCart(updatedItems);
  }

  /**
   * Update item quantity
   */
  updateItemQuantity(index: number, quantity: number): void {
    const currentCart = this.cartState();
    const updatedItems = currentCart.items.map((item, i) => {
      if (i === index) {
        return this.recalculateItem({ ...item, quantity });
      }
      return item;
    });

    this.updateCart(updatedItems);
  }

  /**
   * Aplica o quita el descuento por producto en una línea del carrito.
   */
  updateItemDiscount(index: number, discount: PosApplicableDiscount | null): void {
    const currentCart = this.cartState();
    const updatedItems = currentCart.items.map((item, i) => {
      if (i !== index) {
        return item;
      }
      return this.recalculateItem({
        ...item,
        product_discount_id: discount?.id ?? null,
        selected_discount: discount,
        price_discount_percentage: discount ? 0 : item.price_discount_percentage,
      });
    });
    this.updateCart(updatedItems);
  }

  /**
   * Porcentaje que baja el precio de la línea. 0 lo quita.
   * No convive con un descuento de producto en la misma línea.
   */
  updateItemPriceDiscount(index: number, percent: number): void {
    const currentCart = this.cartState();
    const priceDiscount = normalizePriceDiscountPercent(percent);
    const updatedItems = currentCart.items.map((item, i) => {
      if (i !== index) {
        return item;
      }
      return this.recalculateItem({
        ...item,
        price_discount_percentage: priceDiscount,
        product_discount_id: priceDiscount > 0 ? null : item.product_discount_id,
        selected_discount: priceDiscount > 0 ? null : item.selected_discount,
      });
    });
    this.updateCart(updatedItems);
  }

  /**
   * Update item price/taxes (pricing option override)
   */
  updateItemPricing(
    index: number,
    pricing: { unit_price: number; iva_percentage: number; ieps_percentage: number; selected_price_list_id?: string }
  ): void {
    const currentCart = this.cartState();
    const updatedItems = currentCart.items.map((item, i) => {
      if (i === index) {
        return this.recalculateItem({
          ...item,
          unit_price: pricing.unit_price,
          iva_percentage: pricing.iva_percentage,
          ieps_percentage: pricing.ieps_percentage,
          selected_price_list_id: pricing.selected_price_list_id ?? item.selected_price_list_id,
        });
      }
      return item;
    });
    this.updateCart(updatedItems);
  }

  replaceItemPricingOptions(
    index: number,
    pricingOptions: POSCartItem['pricing_options']
  ): void {
    const currentCart = this.cartState();
    const updatedItems = currentCart.items.map((item, i) =>
      i === index ? { ...item, pricing_options: pricingOptions } : item
    );
    this.updateCart(updatedItems);
  }

  /**
   * Remove item from cart
   */
  removeItem(index: number): void {
    const currentCart = this.cartState();
    const updatedItems = currentCart.items.filter((_, i) => i !== index);
    this.updateCart(updatedItems);
  }

  /**
   * Clear cart
   */
  clearCart(): void {
    this.cartState.set({
      items: [],
      total_gross_subtotal: 0,
      total_discount: 0,
      total_price_discount: 0,
      total_subtotal: 0,
      total_iva: 0,
      total_ieps: 0,
      global_discount_id: null,
      selected_global_discount: null,
      global_discount_amount: 0,
      grand_total: 0
    });
  }

  replaceCart(items: POSCartItem[], globalDiscount?: GlobalDiscount | null): void {
    this.updateCart(items, globalDiscount);
  }

  /**
   * Aplica o quita un descuento global de orden.
   */
  setGlobalDiscount(discount: GlobalDiscount | null): void {
    const currentCart = this.cartState();
    this.updateCart(currentCart.items, discount);
  }

  /**
   * Recalculate item totals (discount before tax).
   */
  recalculateItem(item: POSCartItem): POSCartItem {
    const priceDiscount = normalizePriceDiscountPercent(item.price_discount_percentage);
    const productDiscount = priceDiscount > 0 ? null : item.selected_discount;
    const preview = priceDiscount > 0
      ? previewPriceDiscount(item.unit_price, item.quantity, priceDiscount)
      : previewLineDiscount(item.unit_price, item.quantity, productDiscount);
    const iva_amount = preview.lineNetSubtotal * (item.iva_percentage / 100);
    const ieps_amount = 0;
    const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    const line_total = round2(preview.lineNetSubtotal + iva_amount + ieps_amount);

    return {
      ...item,
      product_uom_id: item.product_uom_id || item.uom_id,
      price_discount_percentage: priceDiscount,
      price_discount_amount: priceDiscount > 0 ? preview.lineDiscount : 0,
      product_discount_id: priceDiscount > 0 ? null : (productDiscount?.id ?? null),
      selected_discount: productDiscount ?? null,
      line_gross_subtotal: preview.lineGrossSubtotal,
      line_discount_amount: preview.lineDiscount,
      subtotal: preview.lineNetSubtotal,
      iva_amount,
      ieps_amount,
      line_total,
    };
  }

  /**
   * Update cart with new items and recalculate totals
   */
  private updateCart(items: POSCartItem[], globalDiscount?: GlobalDiscount | null): void {
    const currentCart = this.cartState();
    const selectedGlobalDiscount =
      globalDiscount !== undefined ? globalDiscount : currentCart.selected_global_discount ?? null;

    const recalculated = items.map((item) => this.recalculateItem(item));
    const total_gross_subtotal = recalculated.reduce((sum, item) => sum + item.line_gross_subtotal, 0);
    const total_price_discount = recalculated.reduce((sum, item) => sum + (item.price_discount_amount ?? 0), 0);
    const total_discount = recalculated.reduce(
      (sum, item) => sum + Math.max(item.line_discount_amount - (item.price_discount_amount ?? 0), 0),
      0,
    );
    const total_subtotal = recalculated.reduce((sum, item) => sum + item.subtotal, 0);
    const total_iva = recalculated.reduce((sum, item) => sum + item.iva_amount, 0);
    const total_ieps = recalculated.reduce((sum, item) => sum + item.ieps_amount, 0);
    const global_discount_amount = previewGlobalDiscount(total_subtotal, selectedGlobalDiscount).amount;
    const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    const grand_total = round2(total_subtotal - global_discount_amount + total_iva + total_ieps);

    this.cartState.set({
      items: recalculated,
      total_gross_subtotal,
      total_discount,
      total_price_discount,
      total_subtotal,
      total_iva,
      total_ieps,
      global_discount_id: selectedGlobalDiscount?.id ?? null,
      selected_global_discount: selectedGlobalDiscount,
      global_discount_amount,
      grand_total,
    });
  }

  /**
   * Crear orden de venta POS (POST /tenant/sales-orders, tipo POS → surtida automática).
   */
  createPosSalesOrder(orderData: SalesOrderFormData): Observable<SalesOrder> {
    return this.http.post<SalesOrder | { data: SalesOrder }>(this.SALES_ORDERS_URL, orderData).pipe(
      map((res) => this.extractPayload(res) as SalesOrder)
    );
  }

  createPosQuotation(
    orderData: SalesOrderFormData & {
      advance_amount?: number;
      advance_case?: 'unknown' | 'products';
      advance_iva_percentage?: number;
      advance_uso_cfdi?: string;
      advance_metodo_pago?: 'PUE' | 'PPD';
      advance_stamp_environment?: 'demo' | 'production';
      advance_forma_pago?: '01' | '02' | '03' | '04' | '28';
    },
  ): Observable<{ folio?: string; id?: string; sales_order_folio?: string }> {
    const { sales_order_type: _salesOrderType, ...rest } = orderData as SalesOrderFormData & {
      sales_order_type?: string;
    };
    return this.http.post<{ folio?: string; id?: string }>(
      `${environment.api}/tenant/quotations`,
      { ...rest, quotation_type: 'POS' },
    );
  }

  /** @deprecated Usar createPosSalesOrder */
  createOrder(orderData: SalesOrderFormData): Observable<SalesOrder> {
    return this.createPosSalesOrder(orderData);
  }
  
  /**
   * Get all POS orders with optional filters
   */
  getOrders(params?: { page?: number; limit?: number; status?: string }): Observable<any> {
    let httpParams = new HttpParams();
    if (params?.page) httpParams = httpParams.set('page', params.page.toString());
    if (params?.limit) httpParams = httpParams.set('limit', params.limit.toString());
    if (params?.status) httpParams = httpParams.set('status', params.status);
    
    return this.http.get(`${this.API_URL}/orders`, { params: httpParams });
  }
  
  /**
   * Get POS order by ID
   */
  getOrderById(orderId: string): Observable<any> {
    return this.http.get(`${this.API_URL}/orders/${orderId}`);
  }
  
  /**
   * Get active orders
   */
  getActiveOrders(): Observable<any> {
    return this.http.get(`${this.API_URL}/orders/active`);
  }
  
  /**
   * Cancel order
   */
  cancelOrder(orderId: string): Observable<any> {
    return this.http.post(`${this.API_URL}/orders/${orderId}/cancel`, {});
  }
  
  // ========== LINE ITEMS ==========
  
  /**
   * Add line to order
   */
  addLineToOrder(orderId: string, lineData: any): Observable<any> {
    return this.http.post(`${this.API_URL}/orders/${orderId}/lines`, lineData);
  }
  
  /**
   * Update line in order
   */
  updateLine(orderId: string, lineId: string, lineData: any): Observable<any> {
    return this.http.patch(`${this.API_URL}/orders/${orderId}/lines/${lineId}`, lineData);
  }
  
  /**
   * Delete line from order
   */
  deleteLine(orderId: string, lineId: string): Observable<any> {
    return this.http.delete(`${this.API_URL}/orders/${orderId}/lines/${lineId}`);
  }
  
  /**
   * Change line status
   */
  changeLineStatus(orderId: string, lineId: string, status: string): Observable<any> {
    return this.http.patch(`${this.API_URL}/orders/${orderId}/lines/${lineId}/status`, { status });
  }
  
  // ========== PAYMENTS ==========
  
  /**
   * Process simple payment
   */
  processPayment(orderId: string, paymentData: {
    payment_method: string;
    amount_paid: number;
    tip?: number;
  }): Observable<any> {
    return this.http.post(`${this.API_URL}/orders/${orderId}/payment`, paymentData);
  }
  
  /**
   * Process split payment
   */
  processSplitPayment(orderId: string, paymentData: {
    payments: Array<{ payment_method: string; amount: number }>;
    tip?: number;
  }): Observable<any> {
    return this.http.post(`${this.API_URL}/orders/${orderId}/split-payment`, paymentData);
  }
  
  // ========== CASH SHIFTS / SESIÓN POS ==========
  // La UI usa el término "sesión POS"; el API actual es `cash-shifts`.

  /**
   * Sesión POS activa (mismo recurso que turno de caja).
   */
  getActivePosSession(posConfigId: string): Observable<any> {
    return this.getCurrentPosSession(posConfigId);
  }

  /**
   * Abrir sesión POS (abre turno de caja).
   */
  openPosSession(shiftData: {
    warehouse_id: string;
    cashier_id: string;
    opening_balance: number;
    notes?: string;
    pos_configuration_id?: string;
  }): Observable<any> {
    return this.openCashShift(shiftData);
  }

  /**
   * Cerrar sesión POS.
   */
  closePosSession(
    shiftId: string,
    data: { closing_balance: number; notes?: string }
  ): Observable<any> {
    return this.closeCashShift(shiftId, data);
  }

  /**
   * Open cash shift
   */
  openCashShift(shiftData: {
    warehouse_id: string;
    cashier_id: string;
    opening_balance: number;
    notes?: string;
    pos_configuration_id?: string;
  }): Observable<any> {
    const payload = {
      pos_configuration_id: shiftData.pos_configuration_id,
      opening_cash: Number(shiftData.opening_balance || 0),
      ...(shiftData.notes?.trim() ? { notes: shiftData.notes.trim() } : {}),
    };
    return this.http.post(`${this.POS_SESSIONS_URL}/open`, payload).pipe(
      map((res: any) => this.extractPayload(res))
    );
  }
  
  /**
   * Get active cash shift
   */
  getActiveCashShift(posConfigId: string): Observable<any> {
    return this.getCurrentPosSession(posConfigId);
  }

  /**
   * Get current session by POS configuration
   */
  getCurrentPosSession(posConfigId: string): Observable<any> {
    return this.http.get(`${this.POS_SESSIONS_URL}/current/${posConfigId}`).pipe(
      map((res: any) => this.extractPayload(res))
    );
  }
  
  /**
   * Get cash shift report (detailed)
   */
  getCashShiftReport(shiftId: string): Observable<any> {
    return this.http.get(`${this.API_URL}/cash-shifts/${shiftId}/report`);
  }
  
  /**
   * Close cash shift
   */
  closeCashShift(shiftId: string, closeData: {
    closing_balance: number;
    notes?: string;
  }): Observable<any> {
    const payload = {
      closing_cash: Number(closeData.closing_balance || 0),
      ...(closeData.notes?.trim() ? { notes: closeData.notes.trim() } : {}),
    };
    return this.http.patch(`${this.POS_SESSIONS_URL}/${shiftId}/close`, payload).pipe(
      map((res: any) => this.extractPayload(res))
    );
  }
  
  /**
   * List cash shifts (sesiones / turnos de caja)
   */
  getCashShifts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    /** UUID sucursal (billing branch), mismo criterio que pos-configurations */
    sucursal?: string;
    status?: 'open' | 'closed';
    opened_from?: string;
    opened_to?: string;
    pos_configuration_id?: string;
  }): Observable<any> {
    let httpParams = new HttpParams();
    if (params?.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit != null) {
      httpParams = httpParams.set('limit', String(params.limit));
    }
    if (params?.search?.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.sucursal?.trim()) {
      httpParams = httpParams.set('sucursal', params.sucursal.trim());
    }
    if (params?.status) {
      httpParams = httpParams.set('status', params.status);
    }
    if (params?.opened_from?.trim()) {
      httpParams = httpParams.set('opened_from', params.opened_from.trim());
    }
    if (params?.opened_to?.trim()) {
      httpParams = httpParams.set('opened_to', params.opened_to.trim());
    }
    if (params?.pos_configuration_id?.trim()) {
      httpParams = httpParams.set('pos_configuration_id', params.pos_configuration_id.trim());
    }

    return this.http.get(`${this.POS_SESSIONS_URL}`, { params: httpParams }).pipe(
      map((res: any) => this.extractPayload(res, true))
    );
  }

  /**
   * Inventory summary for POS session (stock + suggested prices)
   */
  getPosSessionInventorySummary(
    sessionId: string,
    params?: PosSessionInventoryParams
  ): Observable<any[]> {
    let httpParams = new HttpParams();
    if (params?.search?.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.warehouse_id?.trim()) {
      httpParams = httpParams.set('warehouse_id', params.warehouse_id.trim());
    }
    if (params?.only_available === true) {
      httpParams = httpParams.set('only_available', 'true');
    }
    if (params?.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit != null) {
      httpParams = httpParams.set('limit', String(params.limit));
    }

    return this.http
      .get<any>(`${this.INVENTORY_URL}/pos-sessions/${sessionId}/summary`, { params: httpParams })
      .pipe(
        map((res: any) => {
          const payload = this.extractPayload(res);
          if (Array.isArray(payload)) return payload;
          if (Array.isArray(payload?.data)) return payload.data;
          return [];
        })
      );
  }

  private extractPayload(response: any, keepListEnvelope = false): any {
    if (response && typeof response === 'object' && 'data' in response) {
      return keepListEnvelope ? response : response.data;
    }
    return response;
  }

  private extractCurrentDailyShiftResponse(response: unknown): CurrentDailyShiftResponse {
    const payload = this.extractPayload(response);
    const daily_shift = this.extractCurrentDailyShift(response);
    if (!payload || typeof payload !== 'object') {
      return {
        daily_shift,
        requires_previous_close: false,
        unclosed_shift_alert: null,
        usd_exchange_rate: null,
        usd_exchange_rate_date: null,
      };
    }

    const obj = payload as Record<string, unknown>;
    const unclosed_shift_alert = parseUnclosedShiftAlert(obj['unclosed_shift_alert']);
    const rate = Number(obj['usd_exchange_rate']);
    return {
      daily_shift,
      requires_previous_close:
        obj['requires_previous_close'] === true || Boolean(unclosed_shift_alert),
      unclosed_shift_alert,
      usd_exchange_rate: Number.isFinite(rate) && rate > 0 ? rate : null,
      usd_exchange_rate_date:
        typeof obj['usd_exchange_rate_date'] === 'string' ? obj['usd_exchange_rate_date'] : null,
    };
  }

  private extractCurrentDailyShift(response: unknown): PosDailyShiftDetail | null {
    const payload = this.extractPayload(response);
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const obj = payload as Record<string, unknown>;
    const candidates = [
      obj['daily_shift'],
      obj['current_daily_shift'],
      obj['current'],
      obj['shift'],
      obj,
    ];

    for (const candidate of candidates) {
      const normalized = normalizeDailyShiftDetail(candidate);
      if (normalized) {
        return normalized;
      }
    }

    return null;
  }

  // ========== DAILY SHIFTS (corte global) ==========

  getDailyShifts(params?: {
    page?: number;
    limit?: number;
    terminal_user_id?: string;
    billing_branch_id?: string;
    shift_date?: string;
    status?: 'open' | 'closed';
  }): Observable<PosDailyShiftListResponse> {
    let httpParams = new HttpParams();
    if (params?.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit != null) {
      httpParams = httpParams.set('limit', String(params.limit));
    }
    if (params?.terminal_user_id?.trim()) {
      httpParams = httpParams.set('terminal_user_id', params.terminal_user_id.trim());
    }
    if (params?.billing_branch_id?.trim()) {
      httpParams = httpParams.set('billing_branch_id', params.billing_branch_id.trim());
    }
    if (params?.shift_date?.trim()) {
      httpParams = httpParams.set('shift_date', params.shift_date.trim());
    }
    if (params?.status) {
      httpParams = httpParams.set('status', params.status);
    }

    return this.http.get(`${this.API_URL}/daily-shifts`, { params: httpParams }).pipe(
      map((res: any) => this.normalizeDailyShiftList(res))
    );
  }

  getDailyShift(id: string): Observable<PosDailyShiftDetail> {
    return this.http.get(`${this.API_URL}/daily-shift/${id}`).pipe(
      map((res: any) => {
        const payload = this.extractPayload(res);
        return normalizeDailyShiftDetail(payload?.daily_shift ?? payload) as PosDailyShiftDetail;
      })
    );
  }

  getCurrentDailyShift(billingBranchId?: string | null): Observable<CurrentDailyShiftResponse> {
    const branchId = billingBranchId?.trim() || this.auth.getBillingBranchId() || '';
    let params = new HttpParams();
    if (branchId) {
      params = params.set('billing_branch_id', branchId);
    }
    return this.http.get(`${this.API_URL}/daily-shift/current`, { params }).pipe(
      map((res: any) => this.extractCurrentDailyShiftResponse(res)),
      catchError((error) => {
        if (error?.status === 404) {
          return of({
            daily_shift: null,
            requires_previous_close: false,
            unclosed_shift_alert: null,
            usd_exchange_rate: null,
            usd_exchange_rate_date: null,
          });
        }
        return throwError(() => error);
      }),
      switchMap((current) => {
        if (dailyShiftIsOpen(current.daily_shift) || !branchId) {
          return of(current);
        }
        return this.resolveOpenShiftFromBranchList(branchId, current);
      })
    );
  }

  private resolveOpenShiftFromBranchList(
    billingBranchId: string,
    current: CurrentDailyShiftResponse
  ): Observable<CurrentDailyShiftResponse> {
    return this.getDailyShifts({ billing_branch_id: billingBranchId, status: 'open' }).pipe(
      switchMap((list) => {
        const open = (list.data ?? []).find((row) => dailyShiftIsOpen(row));
        if (!open?.id) {
          return of(current);
        }
        return this.getDailyShift(open.id).pipe(
          map((detail) => {
            const alert =
              current.unclosed_shift_alert ??
              (detail.is_previous_day ? unclosedAlertFromShift(detail) : null);
            return {
              daily_shift: detail,
              requires_previous_close: Boolean(alert) || detail.is_previous_day === true,
              unclosed_shift_alert: alert,
              usd_exchange_rate: current.usd_exchange_rate ?? null,
              usd_exchange_rate_date: current.usd_exchange_rate_date ?? null,
            };
          }),
          catchError(() =>
            of({
              daily_shift: open as PosDailyShiftDetail,
              requires_previous_close: open.is_previous_day === true,
              unclosed_shift_alert: open.is_previous_day
                ? unclosedAlertFromShift(open)
                : null,
              usd_exchange_rate: current.usd_exchange_rate ?? null,
              usd_exchange_rate_date: current.usd_exchange_rate_date ?? null,
            })
          )
        );
      }),
      catchError(() => of(current))
    );
  }

  openDailyShift(data: {
    opening_cash_mxn: number;
    opening_cash_usd?: number;
    notes?: string;
    billing_branch_id?: string;
  }): Observable<OpenDailyShiftResponse> {
    const branchId = data.billing_branch_id?.trim() || this.auth.getBillingBranchId() || undefined;
    return this.http.post(`${this.API_URL}/daily-shift/open`, {
      ...data,
      ...(branchId ? { billing_branch_id: branchId } : {}),
    }).pipe(
      map((res: any) => {
        const payload = this.extractPayload(res);
        const daily_shift = normalizeDailyShiftDetail(payload?.daily_shift ?? payload) as PosDailyShiftDetail;
        return {
          message: payload?.message,
          daily_shift,
          queued_sales_assigned:
            typeof payload?.queued_sales_assigned === 'number'
              ? payload.queued_sales_assigned
              : undefined,
        };
      })
    );
  }

  closeDailyShift(id: string, data: {
    closing_cash_mxn: number;
    closing_cash_usd?: number;
    denominations?: Array<{ currency: 'MXN' | 'USD'; denomination: number; bill_count: number }>;
    notes?: string;
  }): Observable<PosDailyShiftDetail> {
    return this.http.patch(`${this.API_URL}/daily-shift/${id}/close`, data).pipe(
      map((res: any) => {
        const payload = this.extractPayload(res);
        return normalizeDailyShiftDetail(payload?.daily_shift ?? payload) as PosDailyShiftDetail;
      })
    );
  }

  /** Salida de dinero de caja (Gasto o Vale, con comentario). */
  createCashOutflow(
    dailyShiftId: string,
    data: { currency: 'MXN' | 'USD'; amount: number; reason: 'expense' | 'voucher'; comment: string },
  ): Observable<unknown> {
    return this.http.post(`${this.API_URL}/daily-shift/${dailyShiftId}/cash-outflows`, data).pipe(
      map((res: any) => this.extractPayload(res))
    );
  }

  createPartialShift(
    dailyShiftId: string,
    data: {
      denominations: Array<{ currency: 'MXN' | 'USD'; denomination: number; bill_count: number }>;
      notes?: string;
      performed_by_user_id?: string;
    }
  ): Observable<unknown> {
    return this.http.post(`${this.API_URL}/daily-shift/${dailyShiftId}/partial-shifts`, data).pipe(
      map((res: any) => this.extractPayload(res))
    );
  }

  validateCashierCode(code: number): Observable<ValidateCashierCodeResponse> {
    const branchId = this.auth.getBillingBranchId();
    return this.http.post(`${this.API_URL}/validate-cashier-code`, {
      code,
      ...(branchId ? { billing_branch_id: branchId } : {}),
    }).pipe(
      map((res: any) => this.extractPayload(res) as ValidateCashierCodeResponse)
    );
  }

  validateSellerCode(code: number): Observable<ValidateSellerCodeResponse> {
    const branchId = this.auth.getBillingBranchId();
    return this.http.post(`${this.API_URL}/validate-seller-code`, {
      code,
      ...(branchId ? { billing_branch_id: branchId } : {}),
    }).pipe(
      map((res: any) => this.extractPayload(res) as ValidateSellerCodeResponse)
    );
  }

  getPendingSales(): Observable<{ pending_sales: unknown[] }> {
    return this.http.get(`${this.API_URL}/pending-sales`, { params: this.branchParams() }).pipe(
      map((res: any) => {
        const payload = this.extractPayload(res);
        const pending =
          payload?.pending_sales ??
          payload?.data ??
          (Array.isArray(payload) ? payload : []);
        return { pending_sales: Array.isArray(pending) ? pending : [] };
      })
    );
  }

  getSalesAwaitingCaja(): Observable<{ sales_in_caja: PosCajaQueueTicket[] }> {
    return this.http.get(`${this.API_URL}/sales-in-caja`, { params: this.branchParams() }).pipe(
      map((res: any) => {
        const payload = this.extractPayload(res);
        const sales =
          payload?.sales_in_caja ??
          payload?.pending_sales ??
          payload?.data ??
          (Array.isArray(payload) ? payload : []);
        return { sales_in_caja: Array.isArray(sales) ? sales : [] };
      })
    );
  }

  recallSaleFromCaja(
    salesOrderId: string,
    sellerUserId?: string | null,
  ): Observable<{ message?: string; caja_was_open?: boolean; recalled_by_name?: string }> {
    return this.http.post(
      `${this.API_URL}/sales/${salesOrderId}/recall-from-caja`,
      this.recallBody(sellerUserId),
    ).pipe(map((res: any) => this.extractPayload(res) ?? res));
  }

  recallQuotationFromCaja(
    quotationId: string,
    sellerUserId?: string | null,
  ): Observable<{ message?: string; caja_was_open?: boolean; recalled_by_name?: string }> {
    return this.http.post(
      `${this.API_URL}/quotations/${quotationId}/recall-from-caja`,
      this.recallBody(sellerUserId),
    ).pipe(map((res: any) => this.extractPayload(res) ?? res));
  }

  watchCajaRecalls(): Observable<PosCajaRecallNotice> {
    return new Observable((subscriber) => {
      const controller = new AbortController();
      const branchId = this.auth.getBillingBranchId();
      const query = branchId ? `?billing_branch_id=${encodeURIComponent(branchId)}` : '';
      fetch(`${this.API_URL}/caja-recalls${query}`, {
        headers: {
          Authorization: `Bearer ${this.auth.token}`,
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
      })
        .then(async (response) => {
          if (response.status === 401 || response.status === 403) {
            subscriber.complete();
            return;
          }
          if (!response.ok || !response.body) {
            subscriber.error(new Error('caja-recalls'));
            return;
          }
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (!controller.signal.aborted) {
            const { value, done } = await reader.read();
            if (done) {
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split('\n\n');
            buffer = chunks.pop() ?? '';
            for (const chunk of chunks) {
              const notice = this.parseCajaLiveChunk(chunk);
              if (notice) {
                subscriber.next(notice);
              }
            }
          }
          if (!controller.signal.aborted) {
            subscriber.error(new Error('caja-recalls cerrado'));
          }
        })
        .catch((error: { name?: string }) => {
          if (controller.signal.aborted || error?.name === 'AbortError') {
            return;
          }
          subscriber.error(error);
        });
      return () => controller.abort();
    });
  }

  private recallBody(sellerUserId?: string | null): { seller_user_id?: string } {
    return sellerUserId ? { seller_user_id: sellerUserId } : {};
  }

  private parseCajaLiveChunk(chunk: string): PosCajaRecallNotice | null {
    const line = chunk
      .split('\n')
      .map((row) => row.trim())
      .find((row) => row.startsWith('data:'));
    if (!line) {
      return null;
    }
    const raw = line.slice(5).trim();
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as PosCajaRecallNotice;
      if ((parsed?.type !== 'recalled' && parsed?.type !== 'arrived') || !parsed.id) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  touchCajaPresence(id: string, kind: 'sale' | 'advance'): Observable<{ in_caja: boolean; message?: string | null; reason?: string | null }> {
    const path = kind === 'advance'
      ? `${this.API_URL}/quotations/${id}/caja-presence`
      : `${this.API_URL}/sales/${id}/caja-presence`;
    return this.http.post(path, {}).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  releaseCajaPresence(id: string, kind: 'sale' | 'advance'): Observable<unknown> {
    const path = kind === 'advance'
      ? `${this.API_URL}/quotations/${id}/caja-release`
      : `${this.API_URL}/sales/${id}/caja-release`;
    return this.http.post(path, {}).pipe(map((res: any) => this.extractPayload(res) ?? res));
  }

  updateSaleCustomer(
    salesOrderId: string,
    data: { customer_id?: number | string | null; walk_in_name?: string; walk_in_phone?: string; walk_in_rfc?: string },
  ): Observable<{ message?: string; customer_id?: number }> {
    return this.http.patch(`${this.API_URL}/sales/${salesOrderId}/customer`, data).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  updateQuotationCustomer(
    quotationId: string,
    data: { customer_id?: number | string | null },
  ): Observable<{ message?: string; customer_id?: number }> {
    return this.http.patch(`${this.API_URL}/quotations/${quotationId}/customer`, data).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  getFolioQuotations(filters: {
    billing_branch_id?: string;
    fiscal_configuration_id?: string;
    search?: string;
    has_advance?: boolean;
    page?: number;
    limit?: number;
  }): Observable<{ data: Quotation[] }> {
    let params = new HttpParams();
    if (filters.billing_branch_id) {
      params = params.set('billing_branch_id', filters.billing_branch_id);
    }
    if (filters.fiscal_configuration_id) {
      params = params.set('fiscal_configuration_id', filters.fiscal_configuration_id);
    }
    if (filters.search) params = params.set('search', filters.search);
    if (filters.has_advance) params = params.set('has_advance', 'true');
    params = params.set('page', String(filters.page ?? 1)).set('limit', String(filters.limit ?? 30));
    return this.http.get<{ data: Quotation[] }>(`${this.API_URL}/folio-quotations`, { params });
  }

  getSalesInProgress(): Observable<{ sales_in_progress: PosSaleInProgress[] }> {
    return this.http.get(`${this.API_URL}/sales-in-progress`, { params: this.branchParams() }).pipe(
      map((res: any) => {
        const payload = this.extractPayload(res);
        const sales =
          payload?.sales_in_progress ??
          payload?.data ??
          (Array.isArray(payload) ? payload : []);
        return { sales_in_progress: Array.isArray(sales) ? sales : [] };
      })
    );
  }

  returnSaleToVentas(salesOrderId: string): Observable<{ message?: string }> {
    return this.http.post(`${this.API_URL}/sales/${salesOrderId}/return-to-sales`, {}).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  returnQuotationToVentas(quotationId: string): Observable<{ message?: string }> {
    return this.http.post(`${this.API_URL}/quotations/${quotationId}/return-to-sales`, {}).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  replacePosSaleCart(
    salesOrderId: string,
    data: {
      line_items: SalesOrderFormData['line_items'];
      customer_id?: number | string;
      global_discount_id?: string;
      walk_in_name?: string;
      walk_in_rfc?: string;
      for_shipping?: boolean;
      requires_shipping?: boolean;
      estimated_delivery_date?: string | null;
      route_id?: string | null;
      notes?: string;
    }
  ): Observable<PosSaleInProgress> {
    return this.http.put(`${this.API_URL}/sales/${salesOrderId}/cart`, data).pipe(
      map((res: any) => (this.extractPayload(res) ?? res) as PosSaleInProgress)
    );
  }

  sendSaleToCaja(salesOrderId: string): Observable<{ sales_order?: { folio?: string; general_status?: string }; message?: string }> {
    return this.http.post(`${this.API_URL}/sales/${salesOrderId}/send-to-caja`, {}).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  sendQuotationToCaja(
    quotationId: string,
    data?: {
      line_items?: SalesOrderFormData['line_items'];
      customer_id?: number | string;
      global_discount_id?: string;
      notes?: string;
      advance_amount?: number;
      advance_uso_cfdi?: string;
      advance_metodo_pago?: 'PUE' | 'PPD';
      advance_stamp_environment?: 'demo' | 'production';
    },
  ): Observable<{ quotation?: { folio?: string }; message?: string }> {
    return this.http.post(`${this.API_URL}/quotations/${quotationId}/send-to-caja`, data ?? {}).pipe(
      map((res: any) => this.extractPayload(res) ?? res)
    );
  }

  collectQuotationAdvance(
    quotationId: string,
    data?: CollectSalePayload,
  ): Observable<{
    folio?: string;
    customer_name?: string | null;
    change_cash_mxn?: number;
    change_cash_usd?: number;
    usd_exchange_rate?: number;
    invoice_id?: string | null;
  }> {
    const branchId = this.auth.getBillingBranchId();
    return this.http.post(`${this.API_URL}/quotations/${quotationId}/collect-advance`, {
      ...(data ?? {}),
      ...(branchId ? { billing_branch_id: branchId } : {}),
    }).pipe(
      map((res: unknown) => (this.extractPayload(res) ?? res) as {
        folio?: string;
        customer_name?: string | null;
        change_cash_mxn?: number;
        change_cash_usd?: number;
        usd_exchange_rate?: number;
        invoice_id?: string | null;
      }),
    );
  }

  registerShiftAbono(
    salesOrderId: string,
    data: {
      amount: number;
      payment_date: string;
      payment_method: 'cash' | 'card' | 'transfer' | 'check';
      reference_number?: string;
      billing_branch_id?: string;
      collected_by_user_id?: string;
    },
  ): Observable<{
    folio?: string;
    amount_pending?: number;
    payment_status?: string;
  }> {
    return this.http.post(`${this.API_URL}/sales/${salesOrderId}/abono`, data).pipe(
      map((res: unknown) => (this.extractPayload(res) ?? res) as {
        folio?: string;
        amount_pending?: number;
        payment_status?: string;
      }),
    );
  }

  /** Categorías para los botones del catálogo (submódulo pos_category_chips). */
  getPosCategories(): Observable<{ id: string; name: string; products: number }[]> {
    return this.http
      .get<{ data?: { id: string; name: string; products: number }[] }>(`${this.INVENTORY_URL}/pos/categories`)
      .pipe(map((res) => (Array.isArray(res?.data) ? res.data : [])));
  }

  /** Venta directa (submódulo): marca la venta pagada en efectivo por el total, sin caja. */
  /** Venta directa: cortes del día de la sucursal (más el abierto). */
  getDirectSaleCortes(): Observable<{ date: string; cortes: DirectSaleCorte[] }> {
    const branchId = this.auth.getBillingBranchId();
    const params: Record<string, string> = branchId ? { billing_branch_id: branchId } : {};
    return this.http
      .get(`${this.API_URL}/direct-cortes`, { params })
      .pipe(map((res: unknown) => (this.extractPayload(res) ?? res) as { date: string; cortes: DirectSaleCorte[] }));
  }

  openDirectSaleCorte(): Observable<{ corte: DirectSaleCorte }> {
    const branchId = this.auth.getBillingBranchId();
    return this.http
      .post(`${this.API_URL}/direct-cortes/open`, branchId ? { billing_branch_id: branchId } : {})
      .pipe(map((res: unknown) => (this.extractPayload(res) ?? res) as { corte: DirectSaleCorte }));
  }

  closeDirectSaleCorte(id: string): Observable<{ corte: DirectSaleCorte; ticket: PosSaleReceipt }> {
    return this.http
      .post(`${this.API_URL}/direct-cortes/${id}/close`, {})
      .pipe(map((res: unknown) => (this.extractPayload(res) ?? res) as { corte: DirectSaleCorte; ticket: PosSaleReceipt }));
  }

  getDirectSaleCorteTicket(id: string): Observable<{ ticket: PosSaleReceipt }> {
    return this.http
      .get(`${this.API_URL}/direct-cortes/${id}/ticket`)
      .pipe(map((res: unknown) => (this.extractPayload(res) ?? res) as { ticket: PosSaleReceipt }));
  }

  directCollectSale(salesOrderId: string): Observable<CollectSaleResponse> {
    const branchId = this.auth.getBillingBranchId();
    return this.http
      .post(`${this.API_URL}/sales/${salesOrderId}/direct-collect`, branchId ? { billing_branch_id: branchId } : {})
      .pipe(map((res: unknown) => normalizeCollectSaleResponse(this.extractPayload(res) ?? res)));
  }

  collectSale(salesOrderId: string, data?: CollectSalePayload): Observable<CollectSaleResponse> {
    const branchId = this.auth.getBillingBranchId();
    return this.http.post(`${this.API_URL}/sales/${salesOrderId}/collect`, {
      ...(data ?? {}),
      ...(branchId ? { billing_branch_id: branchId } : {}),
    }).pipe(
      map((res: unknown) => {
        const payload = this.extractPayload(res) ?? res;
        return normalizeCollectSaleResponse(payload);
      })
    );
  }

  getSaleReceipt(salesOrderId: string): Observable<PosSaleReceipt | null> {
    return this.http.get(`${this.API_URL}/sales/${salesOrderId}/receipt`).pipe(
      map((res: unknown) => normalizePosSaleReceipt(this.extractPayload(res) ?? res))
    );
  }

  getCollectedSales(params?: { daily_shift_id?: string }): Observable<CollectedSalesResponse> {
    let httpParams = this.branchParams();
    if (params?.daily_shift_id?.trim()) {
      httpParams = httpParams.set('daily_shift_id', params.daily_shift_id.trim());
    }
    return this.http.get(`${this.API_URL}/collected-sales`, { params: httpParams }).pipe(
      map((res: any) => normalizeCollectedSalesResponse(this.extractPayload(res)))
    );
  }

  getSaleCollection(salesOrderId: string): Observable<unknown> {
    return this.http.get(`${this.API_URL}/sales/${salesOrderId}/collection`).pipe(
      map((res: any) => this.extractPayload(res))
    );
  }

  getPosInventorySummary(params?: {
    search?: string;
    product_id?: string;
    warehouse_id?: string;
    billing_branch_id?: string;
    category_id?: string;
    page?: number;
    limit?: number;
  }): Observable<PosInventorySummaryResponse> {
    let httpParams = new HttpParams();
    if (params?.search?.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.warehouse_id?.trim()) {
      httpParams = httpParams.set('warehouse_id', params.warehouse_id.trim());
    }
    if (params?.product_id?.trim()) {
      httpParams = httpParams.set('product_id', params.product_id.trim());
    }
    if (params?.category_id?.trim()) {
      httpParams = httpParams.set('category_id', params.category_id.trim());
    }
    if (params?.page != null) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params?.limit != null) {
      httpParams = httpParams.set('limit', String(params.limit));
    }

    const branchId = params?.billing_branch_id?.trim() || this.auth.getBillingBranchId();
    if (branchId) {
      httpParams = httpParams.set('billing_branch_id', branchId);
    }

    return this.http.get(`${this.INVENTORY_URL}/pos/summary`, { params: httpParams }).pipe(
      map((res: unknown) => normalizePosInventorySummary(this.unwrapPosSummaryEnvelope(res)))
    );
  }

  getPosBranchStock(search: string): Observable<PosBranchStockResponse> {
    const httpParams = new HttpParams().set('search', search.trim());
    return this.http.get(`${this.INVENTORY_URL}/pos/branch-stock`, { params: httpParams }).pipe(
      map((res: unknown) => normalizePosBranchStock(res)),
    );
  }

  private branchParams(): HttpParams {
    const branchId = this.auth.getBillingBranchId();
    return branchId ? new HttpParams().set('billing_branch_id', branchId) : new HttpParams();
  }

  private unwrapPosSummaryEnvelope(response: unknown): unknown {
    if (!response || typeof response !== 'object') {
      return response;
    }
    const root = response as Record<string, unknown>;
    const inner = root['data'];
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      return inner;
    }
    return response;
  }

  private normalizeDailyShiftList(res: unknown): PosDailyShiftListResponse {
    if (res == null) {
      return { data: [], total: 0 };
    }
    if (Array.isArray(res)) {
      return { data: res as PosDailyShiftListItem[], total: res.length };
    }
    const obj = res as Record<string, unknown>;
    const raw =
      obj['data'] ??
      obj['daily_shifts'] ??
      obj['shifts'] ??
      obj['results'] ??
      obj['items'];
    const data = Array.isArray(raw) ? (raw as PosDailyShiftListItem[]) : [];
    const total =
      (typeof obj['total'] === 'number' ? obj['total'] : null) ??
      (typeof obj['count'] === 'number' ? obj['count'] : null) ??
      data.length;
    return { data, total };
  }
  
  // ========== TABLES ==========
  
  /**
   * List tables
   */
  getTables(params?: { warehouse_id?: string; status?: string }): Observable<any> {
    let httpParams = new HttpParams();
    if (params?.warehouse_id) httpParams = httpParams.set('warehouse_id', params.warehouse_id);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    
    return this.http.get(`${this.API_URL}/tables`, { params: httpParams });
  }
  
  /**
   * Create table
   */
  createTable(tableData: {
    warehouse_id: string;
    table_number: string;
    zone?: string;
    capacity?: number;
  }): Observable<any> {
    return this.http.post(`${this.API_URL}/tables`, tableData);
  }
  
  /**
   * Update table
   */
  updateTable(tableId: string, tableData: { status?: string }): Observable<any> {
    return this.http.patch(`${this.API_URL}/tables/${tableId}`, tableData);
  }
  
  /**
   * Release table
   */
  releaseTable(tableId: string): Observable<any> {
    return this.http.post(`${this.API_URL}/tables/${tableId}/release`, {});
  }
  
  // ========== REPORTS ==========
  
  /**
   * Get daily sales report
   */
  getDailySales(params: { date: string; warehouse_id?: string }): Observable<any> {
    let httpParams = new HttpParams().set('date', params.date);
    if (params.warehouse_id) httpParams = httpParams.set('warehouse_id', params.warehouse_id);
    
    return this.http.get(`${this.API_URL}/reports/daily-sales`, { params: httpParams });
  }
  
  /**
   * Get waiter performance report
   */
  getWaiterPerformance(params: { start_date: string; end_date: string }): Observable<any> {
    const httpParams = new HttpParams()
      .set('start_date', params.start_date)
      .set('end_date', params.end_date);
    
    return this.http.get(`${this.API_URL}/reports/waiter-performance`, { params: httpParams });
  }
  
  /**
   * Get top products report
   */
  getTopProducts(params: { start_date: string; end_date: string; limit?: number }): Observable<any> {
    let httpParams = new HttpParams()
      .set('start_date', params.start_date)
      .set('end_date', params.end_date);
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());
    
    return this.http.get(`${this.API_URL}/reports/top-products`, { params: httpParams });
  }
  
  /**
   * Get shift summary report
   */
  getShiftSummary(shiftId: string): Observable<any> {
    return this.http.get(`${this.API_URL}/reports/shift-summary/${shiftId}`);
  }
}
