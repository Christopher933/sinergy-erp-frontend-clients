/** Entregas por envío: pre-reporte del chofer (LOG-01) y Retorno de unidad (LOG-02). */

export type StopDeliveryStatus = 'delivered' | 'partial' | 'not_delivered';
export type StopDeliveryReason = 'customer_rejected_good' | 'damaged' | 'missing' | 'customer_absent' | 'other';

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
  customer_rejected_good: 'No lo quiso, está en buen estado',
  damaged: 'Va en mal estado (merma)',
  missing: 'No venía en la unidad',
  customer_absent: 'Cerrado o no había quién recibiera',
  other: 'Otro motivo',
};

export const DELIVERY_REASON_SHORT: Record<StopDeliveryReason, string> = {
  customer_rejected_good: 'No lo quiso',
  damaged: 'Merma',
  missing: 'No venía',
  customer_absent: 'No había nadie',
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

/** Lo que no se entregó: se repone en otra entrega o ya no lo quiere. */
export type PendingAction = 'redeliver' | 'drop';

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
  reported_reason: StopDeliveryReason | null;
  reported_notes: string | null;
  delivered_quantity: number | null;
  returned_good_quantity: number | null;
  returned_damaged_quantity: number | null;
  restocked_quantity: number;
  waste_status: 'pending' | 'registered' | null;
  pending_action: PendingAction | null;
  /** Motivo de quien revisó el retorno. */
  approved_reason: StopDeliveryReason | null;
  approved_notes: string | null;
}

export interface DeliveryStop {
  id: string;
  stop_sequence: number;
  sales_order_id: string;
  folio: string | null;
  /** 1 = primera reposición (el folio ya trae -R1). */
  redelivery_number?: number | null;
  order_status: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  address_summary: string | null;
  latitude: number | null;
  longitude: number | null;
  delivery_started_at: string | null;
  delivery_receiver_name: string | null;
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
  folio: string | null;
  shipping_date: string;
  status: string;
  driver_id: string;
  driver_name: string | null;
  truck_id: string;
  truck_name: string | null;
  truck_placa: string | null;
  origin_billing_branch_id: string | null;
  origin_billing_branch_name: string | null;
  origin_latitude: number | null;
  origin_longitude: number | null;
  /** Bodega ya empezó a recibir la unidad. */
  return_started_at: string | null;
  notes: string | null;
  returned_at: string | null;
  return_notes: string | null;
  /** Falta que Caja reciba documentos y efectivo (solo empresas con esa etapa). */
  cash_return_pending?: boolean;
  progress: ShippingDeliveryProgress;
  stops: DeliveryStop[];
  /** La organización decide por producto qué se repone. */
  redelivery_enabled?: boolean;
  /** Solo al cerrar: avisos de inventario / merma. */
  warnings?: string[];
}

/** Aviso de Logística: cambió el viaje del chofer. */
export interface DriverNotice {
  id: string;
  kind: 'stop_removed' | 'stop_added' | 'trip_removed' | 'trip_assigned' | 'trip_cancelled';
  message: string;
  shipping_id: string | null;
  sales_order_id: string | null;
  created_at: string;
}

export const DRIVER_NOTICE_EVENT = 'driver:notice';

export interface DriverShipmentSummary {
  id: string;
  folio: string | null;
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
  receiver_name?: string | null;
  lines?: Array<{
    sales_order_detail_id: string;
    delivered_quantity: number;
    reason?: StopDeliveryReason | null;
    notes?: string | null;
  }>;
}

export interface ApproveStopPayload {
  status: StopDeliveryStatus;
  notes?: string | null;
  lines?: Array<{
    sales_order_detail_id: string;
    delivered_quantity: number;
    returned_good_quantity: number;
    returned_damaged_quantity: number;
    pending_action?: PendingAction | null;
    reason?: StopDeliveryReason | null;
    reason_notes?: string | null;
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
  return_started_at: string | null;
  folio: string | null;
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
  source?: 'driver' | 'operator' | 'logistics';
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
