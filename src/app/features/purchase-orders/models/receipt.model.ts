/**
 * Receipt Item - Item recibido en una orden de compra
 */
export interface ReceivedItem {
  line_item_id: string;
  /** Pesaje: kilos reales de toda la línea según la báscula. */
  received_weight?: number;
  product_id: string;
  product_uom_id: string;
  quantity: number;
  unit_total: number;
  iva_percentage: number;
  iva_unit: number;
  ieps_percentage: number;
  ieps_unit: number;
  expiration_date?: string | null;
  lot_mode?: LotMode;
  lots?: ReceivedLot[];
  /** Tamaño de la pieza (8, 12). Independiente de product_uom_id. */
  measure?: number;
  /** UoM de catálogo del tamaño (Foot, PIES). No es la UOM de la OC. */
  measure_uom_id?: string;
  /** Merma (lote único): parte de `quantity` que llegó mal. */
  rejected_quantity?: number;
  /** Motivo de la merma de la línea. */
  rejection_reason?: WasteReasonCode;
  rejection_notes?: string;
}

/** Motivos de merma (mismos códigos que el módulo Mermas). */
export type WasteReasonCode = 'quality' | 'expiration' | 'damage' | 'return' | 'other';

export const RECEIPT_WASTE_REASONS: { value: WasteReasonCode; label: string }[] = [
  { value: 'quality', label: 'Calidad' },
  { value: 'expiration', label: 'Caducidad' },
  { value: 'damage', label: 'Maltrato' },
  { value: 'return', label: 'Devolución' },
  { value: 'other', label: 'Otro' },
];

export type LotMode = 'single' | 'multiple';

export interface ReceivedLot {
  tag_identifier: string;
  quantity: number | null;
  product_uom_id: string;
  measure?: number | null;
  measure_uom_id?: string;
  /** Merma del lote: parte de `quantity` que llegó mal. */
  rejected_quantity?: number | null;
}

export interface UomCatalogItem {
  id: string;
  name: string;
  abbreviation?: string;
}

/**
 * Receipt Request - Payload para recibir items
 */
export interface ReceiptRequest {
  received_items: ReceivedItem[];
  /** Obligatorio si queda faltante contra lo pedido. */
  shortage_reason?: string;
  notes?: string;
}

/** Línea de una recepción guardada (UOM de la línea de la OC). */
export interface PurchaseOrderReceptionLine {
  line_item_id: string;
  product_id: string;
  product_name: string | null;
  uom_name: string | null;
  ordered_quantity: number;
  previously_received_quantity: number;
  received_quantity: number;
  rejected_quantity: number;
  accepted_quantity: number;
  shortage_quantity: number;
  rejection_reason: WasteReasonCode | null;
  rejection_notes: string | null;
  batch_numbers: string[];
}

export interface PurchaseOrderReception {
  id: string;
  reception_number: number;
  reception_type: 'complete' | 'partial';
  shortage_reason: string | null;
  notes: string | null;
  total_received: number;
  total_rejected: number;
  total_shortage: number;
  lines: PurchaseOrderReceptionLine[];
  created_at: string;
  created_by_name: string | null;
}

/** Merma ligada a la OC (resumen para la pestaña Recepciones). */
export interface PurchaseOrderWasteRow {
  id: string;
  folio: string;
  source: string;
  reason: WasteReasonCode;
  product_name: string | null;
  batch_number: string | null;
  quantity: number;
  uom_name: string | null;
  total_cost: number | null;
  resolution_status: 'pending' | 'replaced' | 'credit_note' | 'absorbed' | null;
  resolution_date: string | null;
  occurred_at: string;
}

export interface PurchaseOrderReceptionsResponse {
  receptions: PurchaseOrderReception[];
  waste: PurchaseOrderWasteRow[];
}

/**
 * Receipt Response - Respuesta del API
 */
export interface ReceiptResponse {
  id: string;
  folio: string;
  general_status: string;
  received_subtotal: number;
  received_iva_total: number;
  received_ieps_total: number;
  received_total: number;
  updated_by: string;
  updated_at: string;
  line_items: ReceivedLineItem[];
  batches?: ReceiptBatch[];
}

export interface ReceiptBatch {
  id?: string;
  batch_number: string;
}

/**
 * Received Line Item - Item recibido en la respuesta
 */
export interface ReceivedLineItem {
  id: string;
  received_original_quantity: number;
  received_converted_quantity: number;
  received_original_uom_id: string;
  received_converted_uom_id: string;
  received_original_product_id: string;
  received_original_unit_total: number;
  received_original_iva_percentage: number;
  received_original_iva_unit: number;
  received_original_ieps_percentage: number;
  received_original_ieps_unit: number;
  updated_by: string;
  updated_at: string;
  batches?: ReceiptBatch[];
  inventory_batches?: ReceiptBatch[];
}
