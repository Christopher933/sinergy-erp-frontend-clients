/** Entregas por envío: pre-reporte del chofer (LOG-01) y Retorno de unidad (LOG-02). */

export type StopDeliveryStatus = 'delivered' | 'partial' | 'not_delivered';
export type StopDeliveryReason = 'customer_rejected_good' | 'damaged' | 'other';

export const DELIVERY_STATUS_LABELS: Record<StopDeliveryStatus, string> = {
  delivered: 'Entregada',
  partial: 'Parcial',
  not_delivered: 'No entregada',
};

/** Tono de `.lp-status` por resultado. */
export const DELIVERY_STATUS_TONES: Record<StopDeliveryStatus, string> = {
  delivered: 'good',
  partial: 'warn',
  not_delivered: 'bad',
};

export const DELIVERY_REASON_LABELS: Record<StopDeliveryReason, string> = {
  customer_rejected_good: 'El cliente ya no lo quiere (producto en buen estado)',
  damaged: 'Producto en mal estado',
  other: 'Otro motivo',
};

export const DELIVERY_REASON_SHORT: Record<StopDeliveryReason, string> = {
  customer_rejected_good: 'Cliente no lo quiere',
  damaged: 'Mal estado',
  other: 'Otro',
};

export interface ShippingDeliveryProgress {
  total: number;
  reported: number;
  delivered: number;
  partial: number;
  not_delivered: number;
  approved: number;
  pending_approval: number;
}

export interface DeliveryLine {
  line_id: string | null;
  sales_order_detail_id: string;
  product_id: string;
  product_name: string;
  sku: string | null;
  uom_name: string | null;
  ordered_quantity: number;
  reported_delivered_quantity: number | null;
  reported_returned_quantity: number | null;
  delivered_quantity: number | null;
  returned_good_quantity: number | null;
  returned_damaged_quantity: number | null;
  restocked_quantity: number;
  waste_status: 'pending' | 'registered' | null;
}

export interface DeliveryStop {
  id: string;
  stop_sequence: number;
  sales_order_id: string;
  folio: string | null;
  order_status: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  address_summary: string | null;
  latitude: number | null;
  longitude: number | null;
  delivery_status: StopDeliveryStatus | null;
  delivery_reason: StopDeliveryReason | null;
  delivery_notes: string | null;
  delivery_photo_url: string | null;
  delivery_signature_url: string | null;
  delivery_reported_at: string | null;
  approved_status: StopDeliveryStatus | null;
  approval_notes: string | null;
  approved_at: string | null;
  lines: DeliveryLine[];
}

export interface DeliveryShipment {
  id: string;
  shipping_date: string;
  status: string;
  driver_id: string;
  driver_name: string | null;
  truck_id: string;
  truck_name: string | null;
  truck_placa: string | null;
  origin_billing_branch_id: string | null;
  origin_billing_branch_name: string | null;
  notes: string | null;
  returned_at: string | null;
  return_notes: string | null;
  progress: ShippingDeliveryProgress;
  stops: DeliveryStop[];
  /** Solo al cerrar: avisos de inventario / merma. */
  warnings?: string[];
}

export interface DriverShipmentSummary {
  id: string;
  shipping_date: string;
  status: string;
  truck_name: string | null;
  truck_placa: string | null;
  origin_billing_branch_name: string | null;
  progress: ShippingDeliveryProgress | null;
}

export interface ReportDeliveryPayload {
  status: StopDeliveryStatus;
  reason?: StopDeliveryReason | null;
  notes?: string | null;
  lines?: Array<{ sales_order_detail_id: string; delivered_quantity: number }>;
}

export interface ApproveStopPayload {
  status: StopDeliveryStatus;
  notes?: string | null;
  lines?: Array<{
    sales_order_detail_id: string;
    delivered_quantity: number;
    returned_good_quantity: number;
    returned_damaged_quantity: number;
  }>;
}

export type UnitReturnListStatus = 'pending' | 'closed' | 'all';

export interface UnitReturnRow {
  id: string;
  shipping_date: string;
  status: string;
  driver_id: string;
  driver_name: string | null;
  truck_name: string | null;
  truck_placa: string | null;
  origin_billing_branch_id: string | null;
  origin_billing_branch_name: string | null;
  returned_at: string | null;
  progress: ShippingDeliveryProgress | null;
}

export interface UnitReturnListResponse {
  data: UnitReturnRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface UnitReturnStats {
  in_route: number;
  stops_total: number;
  stops_delivered: number;
  pending_approval: number;
  ready_to_close: number;
  closed_today: number;
}

/** Evento en vivo `shipping:delivery-changed`. */
export interface ShippingDeliveryEvent {
  shipping_id: string;
  progress?: ShippingDeliveryProgress;
  stop_id?: string;
  sales_order_id?: string;
  closed?: boolean;
  source?: 'driver' | 'operator';
}

export const SHIPPING_DELIVERY_EVENT = 'shipping:delivery-changed';

/** "5/10" + porcentaje para la barra. */
export function progressParts(progress: ShippingDeliveryProgress | null | undefined): {
  label: string;
  percent: number;
  total: number;
} {
  const total = progress?.total ?? 0;
  const delivered = progress?.delivered ?? 0;
  return {
    label: `${delivered}/${total}`,
    percent: total > 0 ? Math.round((delivered / total) * 100) : 0,
    total,
  };
}
