import type { CustomerBillingClass } from '../../customers/models/customer-billing-class.model';

export type OrderDocumentKind = 'RE' | 'CN' | 'CR' | 'N';
export type BillingDocument = 'invoice' | 'remission' | 'notice';
export type BillingPayment = 'cash' | 'transfer' | 'pending' | 'credit';

/** El servidor avisa cuando cambia el documento de una orden. */
export const DELIVERY_BILLING_EVENT = 'delivery-billing:changed';

export const DOCUMENT_KIND_LABELS: Record<OrderDocumentKind, string> = {
  RE: 'Remisión',
  CN: 'Factura contado',
  CR: 'Factura crédito',
  N: 'Notificación',
};

export interface OrderDocument {
  id: string;
  kind: OrderDocumentKind;
  /** «CR-201202». */
  folio: string;
  collects_cash: boolean;
}

export interface BillingOrder {
  id: string;
  folio: string;
  /** Entrega de lo que faltó: sale con su propia N. */
  is_redelivery: boolean;
  sequence: number;
  customer_name: string;
  fiscal_name: string | null;
  status: string;
  /** Mesa de control ya la confirmó. */
  assembled: boolean;
  to_weigh: boolean;
  total: number;
  balance: number;
  currency: string;
  /** Con qué trabaja el cliente. null = sin clasificar. */
  billing_class: CustomerBillingClass | null;
  suggested: { document: 'invoice' | 'remission'; payment: BillingPayment; as_public: boolean };
  missing_fiscal: string[];
  public_customer: boolean;
  has_advance: boolean;
  /** Con qué sale. null = Facturación no la ha trabajado. */
  document: OrderDocument | null;
}

export interface BillingShipment {
  id: string;
  folio: string | null;
  date: string;
  status: string;
  driver_name: string | null;
  unit: string | null;
  branch_name: string | null;
  route: string | null;
  ready: number;
  total: number;
  orders: BillingOrder[];
}

export interface CreateOrderDocumentPayload {
  document: BillingDocument;
  payment: BillingPayment;
  uso_cfdi?: string;
  /** A público en general, o a nombre del cliente. */
  as_public?: boolean;
  regimen_fiscal?: string;
}

export type DocumentSeries = Record<OrderDocumentKind, number>;

export type DocumentCheck = 'pending' | 'received' | 'missing';

export interface ReturnDocument {
  id: string | null;
  sales_order_id: string;
  order_folio: string;
  customer_name: string;
  folio: string | null;
  kind: OrderDocumentKind | null;
  collects_cash: boolean;
  amount_due: number;
  expected: number;
  balance: number;
  amount_received: number | null;
  outcome: 'delivered' | 'partial' | 'not_delivered' | null;
  status: DocumentCheck;
  notes: string | null;
  payment_id: string | null;
}

export interface DriverReturn {
  id: string;
  folio: string | null;
  date: string;
  status: string;
  driver_name: string | null;
  unit: string | null;
  branch_name: string | null;
  route: string | null;
  started_at: string | null;
  closed_at: string | null;
  cashier_name: string | null;
  notes: string | null;
  returned_at: string | null;
  /** Órdenes con la mercancía ya revisada. */
  goods_done: number;
  goods_reviewed: boolean;
  documents: ReturnDocument[];
  counts: Record<OrderDocumentKind, number>;
  received: number;
  missing: number;
  cash_expected: number;
  cash_received: number;
  /** Lo que impide cerrar, en frases. */
  blockers: string[];
  warnings?: string[];
}

export type DriverReturnStatus = 'pending' | 'closed' | 'all';

/** «8 facturas · 2 remisiones». */
export function documentCounts(kinds: Array<OrderDocumentKind | null>): string {
  const count = (...list: OrderDocumentKind[]) => kinds.filter((kind) => kind && list.includes(kind)).length;
  const parts: Array<[number, string, string]> = [
    [count('CN', 'CR'), 'factura', 'facturas'],
    [count('RE'), 'remisión', 'remisiones'],
    [count('N'), 'notificación', 'notificaciones'],
  ];
  return parts
    .filter(([total]) => total)
    .map(([total, one, many]) => `${total} ${total === 1 ? one : many}`)
    .join(' · ');
}
