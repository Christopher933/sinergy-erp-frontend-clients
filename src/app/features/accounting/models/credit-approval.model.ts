export type CreditHoldStatus = 'pending' | 'approved' | 'rejected';
export type CreditHoldReason = 'overdue' | 'limit' | 'no_credit' | 'unchecked';

export interface CreditHoldOrder {
  sales_order_id: string;
  customer_id: number;
  folio: string;
  customer: string;
  branch: string;
  seller: string | null;
  general_status: string;
  delivery_date: string | null;
  status: CreditHoldStatus;
  reasons: CreditHoldReason[];
  order_total: number;
  overdue: number;
  /** Todo lo que debe la razón social, con esta orden. */
  debt: number;
  credit_limit: number | null;
  by_agreement: boolean;
  note: string | null;
  decided_by: string | null;
  decided_at: string | null;
}

export interface CreditAgreement {
  id: string;
  customer_id: number;
  customer: string;
  promised_date: string;
  max_debt: number;
  note: string;
  created_by: string | null;
}

export interface CreditApprovals {
  orders: CreditHoldOrder[];
  agreements: CreditAgreement[];
}

export interface ApproveCredit {
  note?: string;
  promised_date?: string;
  max_debt?: number;
}
