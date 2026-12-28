export type ReceivableCurrency = 'MXN' | 'USD';
export type ReceivableStatus = 'all' | 'overdue' | 'upcoming';
export type ReceivableSaleType = 'all' | 'credit' | 'cash';
export type AgingDetail = 'company' | 'branch' | 'document';

export interface AgingAmounts {
  overdue: number;
  overdue_buckets: number[];
  upcoming: number;
  upcoming_buckets: number[];
  total: number;
  documents: number;
  max_days_overdue: number;
}

export interface AgingRow extends AgingAmounts {
  key: string;
  currency: ReceivableCurrency;
  customer_id: number;
  customer_ids: number[];
  name: string;
  /** Nombre corto; `null` si la razón social tiene varias sucursales. */
  code: string | null;
  rfc: string | null;
  agent_ids: Array<string | null>;
  credit_days: number | null;
  branches: AgingRow[];
}

export interface CollectionAgent {
  id: string;
  name: string;
  email: string | null;
  customers: number;
}

export interface ReceivableParty {
  customer_id: number;
  code: string;
  company: string;
  rfc: string | null;
  agent_id: string | null;
  credit_days: number | null;
}

export interface AgingReport {
  cut_date: string;
  bucket_days: number;
  bucket_labels: string[];
  rows: AgingRow[];
  totals: Array<AgingAmounts & { currency: ReceivableCurrency; customers: number }>;
  agents: CollectionAgent[];
  settled_customers: ReceivableParty[];
}

export interface AgingQuery {
  fiscal_configuration_id?: string;
  cut_date?: string;
  bucket_days?: number;
  status?: ReceivableStatus;
  sale_type?: ReceivableSaleType;
  agent?: string;
  search?: string;
}

export interface StatementRow {
  id: string;
  sales_order_id: string;
  fiscal_configuration_id: string;
  date: string;
  kind: 'charge' | 'payment' | 'credit_note' | 'reversal' | 'cancellation';
  folio: string;
  invoice: string | null;
  payment_method: 'PUE' | 'PPD' | null;
  is_credit: boolean;
  method: string | null;
  reference: string | null;
  charge: number;
  payment: number;
  balance: number | null;
  due_date: string | null;
  days_overdue: number | null;
}

export interface StatementSection {
  key: string;
  customer_id: number;
  code: string;
  company: string;
  currency: ReceivableCurrency;
  opening: number;
  charges: number;
  payments: number;
  closing: number;
  overdue: number;
  rows: StatementRow[];
}

export interface StatementTotals {
  currency: ReceivableCurrency;
  opening: number;
  charges: number;
  payments: number;
  closing: number;
  overdue: number;
}

export interface StatementReport {
  date_from: string | null;
  date_to: string;
  only_pending: boolean;
  customer: ReceivableParty;
  customer_ids: number[];
  sections: StatementSection[];
  totals: StatementTotals[];
}

export interface StatementQuery {
  customer_id?: number;
  scope?: 'company' | 'branch';
  fiscal_configuration_id?: string;
  date_from?: string;
  date_to?: string;
  only_pending?: boolean;
}

export type ComplementStatus = 'pending' | 'stamped' | 'none' | 'failed';
export type ReceivablePaymentMethod = 'transfer' | 'cash' | 'check' | 'card';

export interface ReceivedPayment {
  id: string;
  folio: string | null;
  date: string;
  amount: number;
  currency: ReceivableCurrency;
  method: string;
  reference: string | null;
  source: string;
  customer_id: number;
  customer: string;
  codes: string;
  folios: string;
  documents: number;
  created_by: string | null;
  account: string | null;
  complement_status: ComplementStatus | null;
  complement_message: string | null;
  /** CEP para abrirlo. */
  complement_id: string | null;
}

export interface CreateReceivablePayment {
  order_ids: string[];
  /** Lo aplicado a cada venta, en el mismo orden. Sin esto se cubre primero lo que vence antes. */
  amounts?: number[];
  amount: number;
  payment_method: ReceivablePaymentMethod;
  payment_date: string;
  reference_number?: string;
  bank_account_id?: string;
  expected_pending: number;
}

export interface ReceivablePaymentResult {
  id: string;
  folio: string;
  amount: number;
  orders: Array<{ folio: string; amount: number; balance: number }>;
  failure: string | null;
  complement: { status: ComplementStatus; message: string | null; invoice_ids: string[] };
}

export interface BankAccount {
  id: string;
  fiscal_configuration_id: string;
  name: string;
  bank_name: string;
  bank_rfc: string;
  account_number: string;
  is_active: boolean | number;
}

export type SaveBankAccount = Omit<BankAccount, 'id' | 'is_active'> & { is_active?: boolean };
