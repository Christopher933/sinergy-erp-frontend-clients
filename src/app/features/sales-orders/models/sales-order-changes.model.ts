/** Renglón nuevo o cambiado al modificar una orden. */
export interface SalesOrderChangedLine {
  id: string;
  quantity?: number;
  unit_price?: number;
  product_uom_id?: string;
  discount_percentage?: number;
  iva_percentage?: number;
  ieps_percentage?: number;
  notes?: string;
}

export interface SalesOrderChanges {
  expected_delivery_date?: string;
  expected_delivery_time?: string | null;
  notes?: string | null;
  delivery_document?: 'invoice' | 'remission' | null;
  delivery_payment?: 'cash' | 'transfer' | 'credit' | null;
  added?: Record<string, unknown>[];
  updated?: SalesOrderChangedLine[];
  removed?: string[];
  notify_group?: { id: string; name?: string };
}

export interface SalesOrderChangesResult {
  in_control_desk: boolean;
  /** Ya no alcanzó el inventario: la orden regresó a espera. */
  moved_to_waiting: boolean;
  summary: string[];
  notice?: { sent: boolean; message?: string } | null;
}

/** Un movimiento del producto (venta o compra). */
export interface ProductMovement {
  id: string;
  folio: string | null;
  date: string | null;
  party: string | null;
  status: string | null;
  quantity: number;
  uom: string | null;
  unit_price: number;
  currency: string | null;
}

export interface ProductMovements {
  customer: ProductMovement[];
  sales: ProductMovement[];
  /** null: sin permiso para ver compras. */
  purchases: ProductMovement[] | null;
}
