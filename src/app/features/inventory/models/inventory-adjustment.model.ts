/** Ajustes de inventario (AJI): entrada manual y reclasificación. API: /tenant/inventory/adjustments */

export type InventoryAdjustmentStatus = 'draft' | 'submitted' | 'posted' | 'cancelled';
export type InventoryAdjustmentLineType = 'reclassification' | 'manual_entry';
export type InventoryAdjustmentReason = 'capture_error' | 'count_surplus' | 'undocumented_return' | 'other';

export const ADJUSTMENT_STATUS_LABELS: Record<InventoryAdjustmentStatus, string> = {
  draft: 'Borrador',
  submitted: 'En autorización',
  posted: 'Autorizado',
  cancelled: 'Cancelado',
};

export const ADJUSTMENT_LINE_TYPE_LABELS: Record<InventoryAdjustmentLineType, string> = {
  reclassification: 'Reclasificación',
  manual_entry: 'Entrada manual',
};

export const ADJUSTMENT_REASON_OPTIONS: Array<{ value: InventoryAdjustmentReason; label: string }> = [
  { value: 'capture_error', label: 'Corrección de captura' },
  { value: 'count_surplus', label: 'Sobrante de conteo' },
  { value: 'undocumented_return', label: 'Devolución sin documento' },
  { value: 'other', label: 'Otro (con nota)' },
];

export interface InventoryAdjustmentUser {
  id: string;
  name: string;
  email: string;
}

export interface InventoryAdjustmentWarehouse {
  id: string;
  name: string;
  code: string | null;
  billing_branch_id: string | null;
  billing_branch_code: string | null;
  billing_branch_city: string | null;
  fiscal_configuration_id: string | null;
  fiscal_razon_social: string | null;
  fiscal_rfc: string | null;
}

export interface InventoryAdjustmentSourceBatch {
  id: string;
  batch_number: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  uom_id: string;
  uom_name: string;
  available_quantity: string | null;
  unit_cost_mxn: string | null;
}

export interface InventoryAdjustmentLine {
  id: string;
  line_type: InventoryAdjustmentLineType;
  line_type_label: string;
  reason: InventoryAdjustmentReason;
  reason_label: string;
  notes: string | null;
  source_batch: InventoryAdjustmentSourceBatch | null;
  source_quantity: string | null;
  product_id: string;
  product_name: string;
  product_sku: string;
  uom_id: string;
  uom_name: string;
  quantity: string;
  unit_cost_mxn: string | null;
  unit_cost_estimated: boolean;
  value_in_mxn: string | null;
  has_evidence: boolean;
  created_batch: { id: string; batch_number: string } | null;
  source_quantity_before_post: string | null;
  source_quantity_after_post: string | null;
  created_at: string;
}

export interface InventoryAdjustment {
  id: string;
  folio: string;
  status: InventoryAdjustmentStatus;
  status_label: string;
  warehouse: InventoryAdjustmentWarehouse;
  notes: string | null;
  created_by_user: InventoryAdjustmentUser | null;
  created_at: string;
  submitted_by_user: InventoryAdjustmentUser | null;
  submitted_at: string | null;
  authorized_by_user: InventoryAdjustmentUser | null;
  authorized_at: string | null;
  authorization_notes: string | null;
  rejected_by_user: InventoryAdjustmentUser | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  cancelled_by_user: InventoryAdjustmentUser | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  totals: {
    lines: number;
    reclassification_lines: number;
    manual_entry_lines: number;
    value_in_mxn: string | null;
    value_out_mxn: string | null;
    products: string[];
  };
  lines: InventoryAdjustmentLine[];
}

export interface InventoryAdjustmentListResponse {
  data: InventoryAdjustment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface InventoryAdjustmentFilters {
  search?: string;
  status?: InventoryAdjustmentStatus;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  warehouse_id?: string;
  batch_id?: string;
  created_from?: string;
  created_to?: string;
}

export interface InventoryAdjustmentLinePayload {
  line_type: InventoryAdjustmentLineType;
  reason: InventoryAdjustmentReason;
  notes?: string | null;
  source_batch_id?: string | null;
  source_quantity?: number | null;
  product_id: string;
  uom_id?: string | null;
  quantity: number;
  unit_cost_mxn?: number | null;
}

export interface AdjustmentProductOption {
  id: string;
  name: string;
  sku: string;
  uoms: Array<{ uom_id: string; name: string; is_base: boolean }>;
}

export interface AdjustmentMonthSummary {
  month: string;
  adjustments: number;
  manual_entry_lines: number;
  manual_entry_value_mxn: string | null;
  reclassification_lines: number;
  reclassification_value_mxn: string | null;
  total_value_mxn: string | null;
}
