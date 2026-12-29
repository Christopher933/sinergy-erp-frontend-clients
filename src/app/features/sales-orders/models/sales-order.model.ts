import type { StopDeliveryReason } from '../../logistics/models/delivery.model';
import { PosSaleCollection } from '../../pos/models/pos-sale-collection.model';
import { PosSaleReceipt, normalizePosSaleReceipt } from '../../pos/models/pos-receipt.model';
import {
  SalesOrderPayment,
  SalesOrderPaymentDisplay,
  SalesOrderPaymentsSummary,
} from './sales-order-payment.model';

export type SalesOrderStatus =
  | 'Creada'
  | 'Reservada'
  | 'En Selección'
  | 'Lista para entrega'
  | 'Lista para envío'
  | 'Surtida'
  | 'En Camino'
  | 'En camión'
  | 'Entregada'
  | 'Entregada parcial'
  | 'No entregada'
  | 'Cancelada';
export type SalesPaymentStatus = 'Pendiente' | 'Pagado';
export type SalesOrderType = 'POS' | 'MANUAL';
export type SalesOrderSaleScope = 'inventory' | 'services' | 'combined';
export type SalesOrderItemKind = 'goods' | 'service';
export type SalesOrderCollectionChannel = 'pos_cobranza' | 'manual' | 'mixed';

export interface SalesOrderUserSummary {
  id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

export interface Customer {
  id: number | string;
  name: string;
  lastname?: string;
  company_name?: string;
  email?: string;
  additional_email?: string;
  phone?: string;
  fiscal_rfc?: string;
  fiscal_person_type?: string | null;
  fiscal_regimen?: string | null;
  fiscal_razon_social?: string;
  fiscal_postal_code?: string;
  /** Legado: usar `fiscal_postal_code`. */
  fiscal_zip_code?: string;
}

export interface SalesOrderCustomerSummary {
  id?: number;
  name?: string;
  lastname?: string;
  display_name?: string;
  company_name?: string;
  is_walk_in?: boolean;
}

export interface SalesOrderLineItem {
  id?: string;
  sales_order_id?: string;
  product_id: string;
  product_uom_id: string;
  /** Concepto libre; reemplaza el nombre del producto al mostrar y facturar. */
  custom_description?: string | null;
  /** Nota de esta línea. */
  notes?: string | null;
  quantity: string | number;
  /** Lo que pidió el cliente cuando se entregó otro peso (Mesa de Control); `quantity` = entregado. */
  quantity_ordered?: string | number | null;
  quantity_base_uom?: string;
  base_uom_id?: string;
  unit_price: string | number;
  discount_percentage?: string | number;
  discount_unit?: string | number;
  line_discount_amount?: string | number;
  applied_product_discount?: SalesOrderAppliedProductDiscount | null;
  iva_percentage?: string | number;
  iva_unit?: string | number;
  ieps_percentage?: string | number;
  ieps_unit?: string | number;
  line_subtotal?: string | number;
  line_iva?: string | number;
  line_ieps?: string | number;
  line_total?: string | number;
  uom_name?: string;
  base_uom_name?: string;
  item_kind?: SalesOrderItemKind;
  product?: {
    id: string;
    name: string;
    sku: string;
    description?: string | null;
    item_kind?: SalesOrderItemKind;
    sat_clave?: string | null;
    sat_code?: string | null;
    codigo_sat?: string | null;
  };
  product_uom?: { id: string; factor: number; uom?: { id?: string; name?: string } };
  base_uom?: { id?: string; name?: string };
  batch_allocations?: any[];
  created_at?: string;
}

export interface SalesOrderInvoice {
  id?: string;
  folio?: string;
  uuid?: string;
  issued_at?: string;
  total?: string | number;
  status?: string;
}

export type SalesDocumentLanguage = 'es' | 'en';

export interface SalesOrderDocument {
  id: string;
  document_type_name: string;
  document_language?: SalesDocumentLanguage | null;
  document_name?: string;
  path?: string;
  uploaded_at?: string;
}

export interface RegenerateSalesDocumentResponse {
  success: boolean;
  message: string;
  document_language: SalesDocumentLanguage;
  keep_previous?: boolean;
}

export interface TicketReciboResponse {
  success: boolean;
  message: string;
  regenerated: boolean;
  receipt?: PosSaleReceipt | null;
  documents?: SalesOrderDocument[];
}

/** @deprecated Use TicketReciboResponse */
export type RegenerateTicketReciboResponse = TicketReciboResponse;

export function normalizeTicketReciboResponse(
  raw: unknown,
  defaultRegenerated = false
): TicketReciboResponse {
  if (!raw || typeof raw !== 'object') {
    return { success: false, message: '', regenerated: defaultRegenerated };
  }

  let source = raw as Record<string, unknown>;
  if (source['data'] && typeof source['data'] === 'object' && !Array.isArray(source['data'])) {
    source = source['data'] as Record<string, unknown>;
  }

  const receiptRaw = source['receipt'];
  const documentsRaw = source['documents'];

  return {
    success: source['success'] === true,
    message: source['message'] != null ? String(source['message']) : '',
    regenerated:
      source['regenerated'] === true ||
      (source['regenerated'] !== false && defaultRegenerated),
    receipt: normalizePosSaleReceipt(receiptRaw),
    documents: Array.isArray(documentsRaw) ? (documentsRaw as SalesOrderDocument[]) : undefined,
  };
}

/** @deprecated Use normalizeTicketReciboResponse */
export const normalizeRegenerateTicketReciboResponse = normalizeTicketReciboResponse;

export interface SalesOrderAppliedProductDiscount {
  product_name?: string;
  discount_name?: string;
  discount_type?: 'percentage' | 'fixed';
  discount_value?: number | string;
  discount_amount?: number | string;
  line_discount_amount?: number | string;
}

export interface SalesOrderAppliedGlobalDiscount {
  global_discount_id?: string;
  discount_name: string;
  discount_type?: 'percentage' | 'fixed';
  discount_value?: number | string;
  discount_amount?: number | string;
}

export interface SalesOrderDiscountSummary {
  line_discount_total: number;
  global_discount_amount: number;
  discount_total: number;
  line_items: SalesOrderAppliedProductDiscount[];
  global_discount: SalesOrderAppliedGlobalDiscount | null;
}

export interface PosUserSummary {
  id?: string;
  first_name?: string;
  last_name?: string;
  pos_user_code?: number | null;
  pos_user_type?: string | null;
}

/** RE remisión · CN factura contado · CR factura crédito · N notificación. */
export type OrderDocumentKind = 'RE' | 'CN' | 'CR' | 'N';

export interface OrderCreditHold {
  status: 'pending' | 'approved' | 'rejected';
  reasons: Array<'overdue' | 'limit' | 'no_credit' | 'unchecked'>;
  note: string | null;
}

export interface SalesOrder {
  id: string;
  /** Folios de sus documentos («RE-12», «CR-201202»). Solo con Facturación antes de salir. */
  document_folios?: string[];
  /** Autorización de crédito. Solo con la regla encendida y si la orden la necesitó. */
  credit_hold?: OrderCreditHold | null;
  tenant_id?: string;
  /** Orden por faltante con fecha de entrega por definir (la pone Ventas). */
  delivery_date_pending?: boolean;
  folio?: string;
  /** Folio del ticket de autofactura (`MZN-CTR-INV-000033`). Null si aún no hay ticket. */
  public_invoice_code?: string | null;
  /** URL del portal de autofactura. Null si no hay ticket o no aplica. */
  self_invoice_url?: string | null;
  fiscal_configuration_id?: string;
  customer_id: number | string;
  warehouse_id?: string | null;
  delivery_date?: string;
  expected_delivery_date?: string;
  /** HH:mm */
  expected_delivery_time?: string | null;
  /** La organización modifica la orden en la ventana completa (también en Mesa de Control). */
  full_edit?: boolean;
  sales_order_type?: SalesOrderType;
  fiscal_razon_social?: string;
  status?: SalesOrderStatus;
  general_status?: SalesOrderStatus;
  pos_stage?: 'caja' | 'ventas' | null;
  can_cancel?: boolean;
  cancel_blocked_reason?: string | null;
  can_send_to_collection?: boolean;
  can_withdraw_from_collection?: boolean;
  advance_invoicing_enabled?: boolean;
  /** La razón social maneja los anticipos solo desde Punto de venta. */
  advances_pos_only?: boolean;
  can_stamp_advance?: boolean;
  can_apply_advance?: boolean;
  advance_invoice?: {
    id: string;
    uuid?: string | null;
    series?: string | null;
    folio?: string | null;
    total?: number;
    applied?: boolean;
  } | null;
  converted_from_quotation_id?: string | null;
  /** Sobre pedido: OV con productos marcados Sobre pedido (Compras los consigue). */
  is_special_order?: boolean | number;
  /** Se capturó con el asistente de IA. */
  created_with_ai?: boolean | number;
  special_order_parent_id?: string | null;
  can_edit_lines?: boolean;
  payment_status: SalesPaymentStatus;
  payment_method?: string | null;
  payment_method_label?: string | null;
  payment_breakdown_label?: string | null;
  collection_channel?: SalesOrderCollectionChannel | null;
  collection_channel_label?: string | null;
  payment_display?: SalesOrderPaymentDisplay | null;
  is_credit?: boolean;
  invoice_requested?: boolean;
  subtotal?: string | number;
  discount_total?: string | number;
  global_discount_amount?: string | number;
  discount_summary?: SalesOrderDiscountSummary;
  iva_total?: string | number;
  ieps_total?: string | number;
  total?: string | number;
  requested_subtotal?: string | number;
  requested_discount_total?: string | number;
  requested_iva_total?: string | number;
  requested_ieps_total?: string | number;
  requested_total?: string | number;
  delivered_subtotal?: string | number;
  delivered_discount_total?: string | number;
  delivered_iva_total?: string | number;
  delivered_ieps_total?: string | number;
  delivered_total?: string | number;
  // legacy compat
  grand_total?: number;
  notes?: string;
  walk_in_name?: string | null;
  walk_in_rfc?: string | null;
  sale_scope?: SalesOrderSaleScope;
  /** Moneda del documento. La factura sale en la misma. */
  currency?: 'MXN' | 'USD' | string;
  /** Pesos por 1 USD cuando la orden es en dólares. */
  exchange_rate?: number | string | null;
  requires_selection_assembly?: boolean;
  /** Marcada para salir en un envío. No significa que ya tenga ruta. */
  for_shipping?: boolean | number | string | null;
  requires_shipping?: boolean | null;
  estimated_delivery_date?: string | null;
  route_id?: string | null;
  logistics_route?: { id: string; name: string; code: string } | null;
  control_desk?: SalesOrderControlDesk | null;
  corroborated_at?: string | null;
  corroborated_by?: string | null;
  corroborated_by_user?: SalesOrderUserSummary | null;
  created_by_user?: SalesOrderUserSummary | null;
  line_items?: SalesOrderLineItem[];
  // legacy compat
  lines?: SalesOrderLineItem[];
  customer?: Customer;
  customer_display_name?: string;
  customer_summary?: SalesOrderCustomerSummary;
  /** Solo en caja, sin guardar: facturar como público en general (XAXX, 616, S01). */
  invoice_as_public?: boolean;
  /** Nombre que va en la factura a público en general (el del cliente). */
  invoice_as_public_name?: string;
  /** Forma de pago SAT sugerida por la caja al cobrar (solo en memoria, no viene del API). */
  cfdi_forma_pago?: string | null;
  pos_collection?: PosSaleCollection;
  seller_user?: PosUserSummary | null;
  assigned_seller_user?: PosUserSummary | null;
  terminal_user?: PosUserSummary;
  collected_by_user?: PosUserSummary;
  warehouse?: { id: string; name: string; zip_code?: string };
  sucursal?: string;
  billing_branch_id?: string;
  billing_branch?: {
    id?: string;
    display_name?: string;
    code?: string;
    city?: string;
    state?: string;
    country?: string;
    address?: string;
    postal_code?: string;
  };
  razon_social?: string;
  fiscal_configuration?: {
    id?: string;
    razon_social?: string;
    business_name?: string;
    rfc?: string;
    prefix?: string | null;
    iva_enabled?: boolean | number;
    ieps_enabled?: boolean | number;
    multi_fiscal_transfers_enabled?: boolean | number;
    persona_type?: string;
    fiscal_regime?: string;
    status?: string;
    finkok_registration_status?: string;
    certificate_serial_number?: string;
  };
  invoices?: SalesOrderInvoice[];
  documents?: SalesOrderDocument[];
  downloads?: SalesOrderDownloads;
  /** Factura principal cuando el listado no pide archivos firmados. */
  invoice?: SalesOrderInvoiceShortcut | null;
  payments?: SalesOrderPayment[];
  payments_summary?: SalesOrderPaymentsSummary;
  shipping?: SalesOrderShippingInfo;
  created_by?: string;
  updated_by?: string;
  created_at: string;
  updated_at: string;
}

export interface SalesOrderShippingInfo {
  has_shipping: boolean;
  shipping_id?: string;
  status?: string;
  driver_name?: string;
  truck_name?: string;
  stop_sequence?: number;
  route_summary?: {
    distance_km?: number;
    stops_count?: number;
  };
  /** Resultado de la entrega: pre-reporte del chofer y aprobación en Retorno de unidad. */
  delivery?: {
    reported_status: 'delivered' | 'partial' | 'not_delivered' | null;
    reason: string | null;
    notes: string | null;
    reported_at: string | null;
    approved_status: 'delivered' | 'partial' | 'not_delivered' | null;
    approved_at: string | null;
    lines: Array<{
      sales_order_detail_id: string;
      ordered_quantity: number;
      delivered_quantity: number | null;
      returned_good_quantity: number | null;
      returned_damaged_quantity: number | null;
    }>;
  } | null;
}

export interface SalesOrderInvoiceShortcut {
  id: string;
  series: string | null;
  folio: string | null;
  uuid: string | null;
  tipo_comprobante: string | null;
  rfc_emisor?: string | null;
  stamp_status: string;
  sat_status: string | null;
  total: number;
  currency: string;
  rfc_receptor: string | null;
  receptor_nombre: string | null;
  stamped_at: string | null;
  updated_at: string | null;
  sat_last_sync_at: string | null;
}

export interface SalesOrderDownloads {
  invoice: SalesOrderInvoiceShortcut | null;
  ticket: { id: string; file_name: string } | null;
  order_document: {
    id: string;
    file_name: string;
    kind: 'original' | 'delivery';
    url: string | null;
  } | null;
}

export interface SalesOrderTrendMonth {
  month: string;
  label: string;
  total: number;
  orders_count: number;
}

export interface SalesOrderTrend {
  currency: string;
  from: string;
  to: string;
  total: number;
  orders_count: number;
  months: SalesOrderTrendMonth[];
}

export type SalesOrderFocus = 'today' | 'late' | 'missing' | 'to_supply' | 'in_desk' | 'ready';
export type SalesOrderOperationStats = Record<SalesOrderFocus, number>;

export interface SalesOrderFilters {
  with_downloads?: boolean;
  search?: string;
  status?: SalesOrderStatus;
  general_status?: SalesOrderStatus | SalesOrderStatus[] | string;
  payment_status?: SalesPaymentStatus;
  collection_channel?: SalesOrderCollectionChannel;
  sales_order_type?: SalesOrderType;
  sale_scope?: SalesOrderSaleScope;
  customer_id?: string | number;
  /** Razón social del cliente: todos los clientes que la comparten. */
  customer_razon?: string;
  /** Solo para restaurar el texto del filtro en la URL. No se envía al API. */
  customer_label?: string;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  dateFrom?: string;
  dateTo?: string;
  is_credit?: boolean;
  /** Folios: no incluye órdenes Pagado. */
  exclude_paid?: boolean;
  /** Folios: solo órdenes con anticipo. */
  has_advance?: boolean;
  /** true: con factura vigente; false: sin factura. */
  invoiced?: boolean;
  /** true: capturadas con IA; false: a mano. */
  with_ai?: boolean;
  /** Clientes que trabajan con remisión. */
  remission?: boolean;
  /** Serie del documento de entrega. */
  document_kind?: OrderDocumentKind;
  /** Órdenes por atender (tarjetas de operación). */
  focus?: SalesOrderFocus;
  assigned_seller_user_id?: string;
}

/** Filtro «Cliente»: un cliente (`id`) o todos los de una razón social (`razon`). */
export interface CustomerFilterOption {
  id: string | null;
  razon: string | null;
  label: string;
}

export interface CustomerOptions {
  groups: Array<{ razon: string; rfc: string | null; customers: number }>;
  customers: Array<{ id: number; name: string; razon: string | null; rfc: string | null; phone: string | null }>;
}

export type SalesOrderExportType = 'headers' | 'details';

export interface SalesOrderExportFilters {
  search?: string;
  general_status?: string | SalesOrderStatus | SalesOrderStatus[];
  payment_status?: string;
  collection_channel?: SalesOrderCollectionChannel;
  sales_order_type?: SalesOrderType;
  sale_scope?: SalesOrderSaleScope;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  customer_id?: number | string;
  customer_razon?: string;
  created_from?: string;
  created_to?: string;
  invoiced?: boolean;
  with_ai?: boolean;
  remission?: boolean;
  /** Serie del documento de entrega. */
  document_kind?: OrderDocumentKind;
  is_credit?: boolean;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface SalesOrderStatBucket {
  count: number;
  amount: number;
}

export interface SalesOrderCurrencyStats {
  count: number;
  amount: number;
  open: SalesOrderStatBucket;
  delivered: SalesOrderStatBucket;
  paid: SalesOrderStatBucket;
  pending: SalesOrderStatBucket;
  /** Canceladas (no cuentan como venta). */
  cancelled: SalesOrderStatBucket;
  /** Surtidas con pago pendiente. */
  delivered_unpaid: SalesOrderStatBucket;
}

/** `stats` del GET /sales-orders: todas las órdenes del filtro, no la página. */
export interface SalesOrderListStats {
  count: number;
  by_currency: {
    MXN: SalesOrderCurrencyStats;
    USD: SalesOrderCurrencyStats;
  };
}

function emptySalesOrderStatBucket(): SalesOrderStatBucket {
  return { count: 0, amount: 0 };
}

function emptySalesOrderCurrencyStats(): SalesOrderCurrencyStats {
  return {
    count: 0,
    amount: 0,
    open: emptySalesOrderStatBucket(),
    delivered: emptySalesOrderStatBucket(),
    paid: emptySalesOrderStatBucket(),
    pending: emptySalesOrderStatBucket(),
    cancelled: emptySalesOrderStatBucket(),
    delivered_unpaid: emptySalesOrderStatBucket(),
  };
}

export function emptySalesOrderListStats(count = 0): SalesOrderListStats {
  return {
    count,
    by_currency: {
      MXN: emptySalesOrderCurrencyStats(),
      USD: emptySalesOrderCurrencyStats(),
    },
  };
}

function mergeSalesOrderStatBucket(raw?: SalesOrderStatBucket | null): SalesOrderStatBucket {
  return {
    count: Number(raw?.count) || 0,
    amount: Number(raw?.amount) || 0,
  };
}

function mergeSalesOrderCurrencyStats(
  raw?: SalesOrderCurrencyStats | null,
): SalesOrderCurrencyStats {
  if (!raw) return emptySalesOrderCurrencyStats();
  return {
    count: Number(raw.count) || 0,
    amount: Number(raw.amount) || 0,
    open: mergeSalesOrderStatBucket(raw.open),
    delivered: mergeSalesOrderStatBucket(raw.delivered),
    paid: mergeSalesOrderStatBucket(raw.paid),
    pending: mergeSalesOrderStatBucket(raw.pending),
    cancelled: mergeSalesOrderStatBucket(raw.cancelled),
    delivered_unpaid: mergeSalesOrderStatBucket(raw.delivered_unpaid),
  };
}

export function normalizeSalesOrderListStats(
  stats?: SalesOrderListStats | null,
  fallbackCount = 0,
): SalesOrderListStats {
  if (!stats?.by_currency) return emptySalesOrderListStats(fallbackCount);
  return {
    count: Number(stats.count) || fallbackCount,
    by_currency: {
      MXN: mergeSalesOrderCurrencyStats(stats.by_currency.MXN),
      USD: mergeSalesOrderCurrencyStats(stats.by_currency.USD),
    },
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrev?: boolean;
  stats?: SalesOrderListStats;
}

export interface SalesOrderControlDeskMissing {
  product_name?: string;
  warehouse_name?: string;
}

export interface SalesOrderControlDesk {
  job_id?: string;
  status?: string;
  progress?: {
    warehouses_done?: number;
    warehouses_total?: number;
  };
  position?: {
    id?: string;
    code?: string;
  } | null;
  missing?: SalesOrderControlDeskMissing[];
}

export interface SalesOrderFormData {
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  customer_id: number | string;
  /** Obligatorio en POS. No enviar en alta MANUAL. */
  warehouse_id?: string;
  expected_delivery_date?: string;
  sales_order_type?: SalesOrderType;
  fiscal_razon_social?: string;
  seller_user_id?: string;
  assigned_seller_user_id?: string;
  payment_status?: string;
  notes?: string;
  walk_in_name?: string;
  walk_in_rfc?: string;
  sale_scope?: SalesOrderSaleScope;
  currency?: 'MXN' | 'USD';
  requires_selection_assembly?: boolean;
  for_shipping?: boolean;
  delivery_document?: 'invoice' | 'remission' | null;
  delivery_payment?: 'cash' | 'transfer' | 'credit' | null;
  requires_shipping?: boolean;
  estimated_delivery_date?: string | null;
  route_id?: string | null;
  global_discount_id?: string;
  line_items: Array<{
    product_id: string;
    product_uom_id: string;
    quantity: number;
    /** Medida vendida (producto por medida). */
    measure?: number;
    /** Lista de flete (producto con flete o renglón FLETE). */
    freight_list_id?: string;
    unit_price: number;
    discount_percentage?: number;
    product_discount_id?: string;
    iva_percentage: number;
    ieps_percentage: number;
    notes?: string | null;
    /** Concepto libre que reemplaza el nombre del producto (se conserva al clonar). */
    custom_description?: string;
  }>;
}

/** true solo cuando la orden está marcada para envío. */
export function isForShippingFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

export interface SalesOrderProductsSummaryParams {
  fiscal_configuration_id: string;
  billing_branch_id: string;
  search?: string;
  page?: number;
  limit?: number;
  sale_scope?: SalesOrderSaleScope;
  /** Solo los productos de interés de este cliente. */
  only_customer_id?: number;
}

export interface SalesOrderDetailPayload {
  header: SalesOrder;
  line_items: SalesOrderLineItem[];
  documents?: SalesOrderDocument[];
  pos_collection?: PosSaleCollection;
  payments?: SalesOrderPayment[];
  payments_summary?: SalesOrderPaymentsSummary;
  payment_display?: SalesOrderPaymentDisplay;
  discount_summary?: SalesOrderDiscountSummary;
  applied_line_discounts?: SalesOrderAppliedProductDiscount[];
  applied_global_discount?: SalesOrderAppliedGlobalDiscount | null;
  shipping?: SalesOrderShippingInfo;
  /** Relación por faltante (verificación de Mesa de Control). */
  backorder_links?: SalesOrderBackorderLinks;
  /** Reposiciones y producto que el cliente ya no quiso (null si la orden no tiene). */
  redeliveries?: SalesOrderDeliveries | null;
}

export interface SalesOrderDelivery {
  /** 0 = entrega original; 1 = primera reposición (-R1). */
  number: number;
  folio: string;
  status: 'open' | 'done' | 'cancelled';
  result: 'delivered' | 'partial' | 'not_delivered' | null;
  trip_id: string | null;
  trip_folio: string | null;
  trip_status: string | null;
  shipping_date: string | null;
  driver_name: string | null;
  receiver_name: string | null;
  reported_at: string | null;
  lines: SalesOrderDeliveryLine[];
}

export interface SalesOrderDeliveryLine {
  product_name: string;
  uom_name: string | null;
  quantity: number;
  /** null = todavía no se reporta. */
  delivered: number | null;
  reason?: StopDeliveryReason | null;
  reason_notes?: string | null;
}

export interface SalesOrderDeliveries {
  deliveries: SalesOrderDelivery[];
  open_number: number | null;
  can_cancel_open: boolean;
  dropped: { product_name: string; uom_name: string | null; quantity: number; amount: number; status: string }[];
  customer_credit: number;
  /** Importe facturado que falta acreditar con nota de crédito. */
  credit_note_pending: number;
  can_apply_drops: boolean;
}

export interface SalesOrderLinkRef {
  id: string;
  folio: string;
  general_status: string;
}

/** De qué orden salió esta por faltante y qué órdenes salieron de ella. */
export interface SalesOrderBackorderLinks {
  parent: SalesOrderLinkRef | null;
  children: SalesOrderLinkRef[];
}

/** Orden por faltante que espera inventario (aviso en la lista). */
export interface WaitingBackorder {
  id: string;
  folio: string;
  general_status: string;
  expected_delivery_date: string | null;
  backorder_of_id: string | null;
  backorder_of_folio: string | null;
  customer_name: string;
  /** Fecha de entrega por definir: Ventas tiene que ponerla. */
  delivery_date_pending?: boolean;
  /** redelivery = otra entrega de la misma orden (OSV-…-R1). */
  kind?: 'shortage' | 'redelivery';
}

export function normalizeSalesOrderDiscountSummary(raw: unknown): SalesOrderDiscountSummary | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const source = raw as Record<string, unknown>;
  const lineItemsRaw = source['line_items'] ?? source['applied_line_discounts'];
  const lineItems = Array.isArray(lineItemsRaw)
    ? (lineItemsRaw as SalesOrderAppliedProductDiscount[])
    : [];

  const globalRaw = source['global_discount'] ?? source['applied_global_discount'];
  let globalDiscount: SalesOrderAppliedGlobalDiscount | null = null;
  if (globalRaw && typeof globalRaw === 'object') {
    const g = globalRaw as Record<string, unknown>;
    if (g['discount_name'] || g['global_discount_id']) {
      globalDiscount = {
        global_discount_id: g['global_discount_id'] as string | undefined,
        discount_name: String(g['discount_name'] ?? ''),
        discount_type: g['discount_type'] as SalesOrderAppliedGlobalDiscount['discount_type'],
        discount_value: g['discount_value'] as number | string | undefined,
        discount_amount: g['discount_amount'] as number | string | undefined,
      };
    }
  }

  const lineDiscountTotal = Number(source['line_discount_total'] ?? 0);
  const globalDiscountAmount = Number(
    source['global_discount_amount'] ?? globalDiscount?.discount_amount ?? 0
  );
  const discountTotal = Number(
    source['discount_total'] ?? lineDiscountTotal + globalDiscountAmount
  );

  if (
    lineDiscountTotal <= 0 &&
    globalDiscountAmount <= 0 &&
    !globalDiscount &&
    lineItems.length === 0
  ) {
    return null;
  }

  return {
    line_discount_total: lineDiscountTotal,
    global_discount_amount: globalDiscountAmount,
    discount_total: discountTotal,
    line_items: lineItems,
    global_discount: globalDiscount,
  };
}

export interface SalesOrderDetailResponse {
  data: SalesOrderDetailPayload;
}
