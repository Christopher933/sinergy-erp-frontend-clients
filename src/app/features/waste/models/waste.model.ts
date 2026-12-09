export type WasteSource = 'purchase_receipt' | 'inventory' | 'return';
export type WasteReason = 'quality' | 'expiration' | 'damage' | 'return' | 'other';
export type WasteResolutionStatus = 'pending' | 'replaced' | 'credit_note' | 'absorbed';

export const WASTE_SOURCE_LABELS: Record<WasteSource, string> = {
  purchase_receipt: 'Recepción de compra',
  inventory: 'Inventario',
  return: 'Devolución',
};

export const WASTE_REASON_LABELS: Record<WasteReason, string> = {
  quality: 'Calidad',
  expiration: 'Caducidad',
  damage: 'Maltrato',
  return: 'Devolución',
  other: 'Otro',
};

export const WASTE_RESOLUTION: Record<WasteResolutionStatus, { label: string; tone: string }> = {
  pending: { label: 'Pendiente', tone: 'late' },
  replaced: { label: 'Repuesto por proveedor', tone: 'good' },
  credit_note: { label: 'Nota de crédito', tone: 'good' },
  absorbed: { label: 'Absorbido', tone: 'muted' },
};

export interface WasteRecord {
  id: string;
  folio: string;
  number: number;
  source: WasteSource;
  reason: WasteReason;
  product_id: string;
  product_name: string | null;
  product_sku: string | null;
  inventory_batch_id: string | null;
  batch_number: string | null;
  warehouse_id: string;
  warehouse_name: string | null;
  quantity: number;
  uom_id: string;
  uom_name: string | null;
  unit_cost: number | null;
  total_cost: number | null;
  notes: string | null;
  evidence_url: string | null;
  purchase_order_id: string | null;
  purchase_order_folio: string | null;
  purchase_order_reception_id: string | null;
  vendor_id: string | null;
  vendor_name: string | null;
  resolution_status: WasteResolutionStatus | null;
  resolution_date: string | null;
  resolution_notes: string | null;
  occurred_at: string;
  created_by_name: string | null;
}

export interface WasteStats {
  total_records: number;
  total_cost: number;
  pending_count: number;
  pending_cost: number;
  recovered_cost: number;
  by_reason: { reason: WasteReason; label: string; records: number; total_cost: number }[];
  by_source: { source: WasteSource; records: number; total_cost: number }[];
}

export interface WasteListResponse {
  data: WasteRecord[];
  total: number;
  page: number;
  limit: number;
  stats: WasteStats;
}

export interface WasteListQuery {
  from?: string;
  to?: string;
  source?: WasteSource | '';
  reason?: WasteReason | '';
  resolution_status?: WasteResolutionStatus | '';
  search?: string;
  page?: number;
  limit?: number;
}

export interface WasteReportProductRow {
  product_id: string;
  product_name: string | null;
  product_sku: string | null;
  uom_name: string | null;
  records: number;
  quantity: number;
  total_cost: number;
  cost_by_reason: Record<WasteReason, number>;
}

export interface WasteReportResponse {
  by_product: WasteReportProductRow[];
  by_period: { period: string; records: number; total_cost: number }[];
}

export interface WasteBatchOption {
  id: string;
  batch_number: string;
  source_tag_identifier: string | null;
  available_quantity: number;
  product_id: string;
  product_name: string | null;
  product_sku: string | null;
  warehouse_name: string | null;
  uom_name: string | null;
  purchase_order_id: string | null;
  purchase_order_folio: string | null;
}

export interface CreateWastePayload {
  inventory_batch_id: string;
  quantity: number;
  reason: WasteReason;
  source?: 'inventory' | 'return';
  notes?: string | null;
  evidence_url?: string | null;
  claim_vendor?: boolean;
}

export interface UpdateWasteResolutionPayload {
  resolution_status: WasteResolutionStatus;
  resolution_date?: string;
  resolution_notes?: string | null;
}

/** Fecha sin hora (AAAA-MM-DD) en formato corto `Aug 3 26`, sin correr el día por zona horaria. */
export function shortDay(value: string | null | undefined): string {
  if (!value) return '—';
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return value;
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
  return `${month} ${d} ${String(y).slice(-2)}`;
}
