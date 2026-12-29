import { ReceivableCurrency } from './receivables.model';

export type ApplicationKind = 'invoice' | 'remission';

export interface ApplicationCompany {
  key: string;
  customer_id: number;
  name: string;
  rfc: string | null;
  branches: number;
  pending: number;
  pending_usd: number;
  overdue: number;
  invoices: number;
  remissions: number;
}

export interface ApplicationDocument {
  sales_order_id: string;
  fiscal_configuration_id: string;
  customer_id: number;
  branch: string;
  folio: string;
  invoice: string | null;
  invoice_id: string | null;
  payment_method: 'PUE' | 'PPD' | null;
  /** CN contado · CR crédito · RE remisión. Sin folio propio: factura anterior a las series. */
  document_kind: 'CN' | 'CR' | 'RE' | null;
  document_folio: string | null;
  status: string;
  currency: ReceivableCurrency;
  date: string;
  due_date: string;
  total: number;
  paid: number;
  balance: number;
  /** La empresa usa folios RE y esta todavía no lo recibe porque no ha salido. */
  awaits_folio: boolean;
  /** Tiene productos sin kilos: aún no se factura. */
  to_weigh: boolean;
}

export interface ApplicationCustomer {
  id: number;
  name: string;
  razon_social: string | null;
  rfc: string | null;
  postal_code: string | null;
  regimen: string | null;
}

export interface ApplicationDetail {
  customer: ApplicationCustomer;
  documents: ApplicationDocument[];
}

/** Renglón a pagar: una factura (con todas sus ventas) o una remisión. */
export interface ApplicationRow {
  key: string;
  kind: 'invoice' | 'remission';
  folio: string;
  /** Serie y folio del CFDI. */
  invoice: string | null;
  document_kind: 'CN' | 'CR' | 'RE' | null;
  invoice_id: string | null;
  payment_method: 'PUE' | 'PPD' | null;
  orders: ApplicationDocument[];
  branches: string[];
  currency: ReceivableCurrency;
  date: string;
  due_date: string;
  total: number;
  balance: number;
}
