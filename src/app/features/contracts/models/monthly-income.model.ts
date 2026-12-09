export type MonthlyIncomeMonthStatus = 'paid' | 'partial' | 'unpaid' | 'none';

export interface MonthlyIncomeContractRow {
  contract_id: string;
  contract_number: string;
  customer_name: string;
  currency: string;
  month_expected: number;
  month_paid: number;
  month_pending: number;
  month_status: MonthlyIncomeMonthStatus;
  prior_amount: number;
  prior_installments: number;
  prior_oldest: string | null;
  /** Solo en el corte HOA: nombre del lote del contrato. */
  property_name?: string;
}

export interface MonthlyIncomeCurrencySummary {
  currency: string;
  expected: number;
  collected: number;
  pending: number;
  collection_pct: number;
  contracts: number;
  paid_contracts: number;
  partial_contracts: number;
  unpaid_contracts: number;
  prior_only_contracts: number;
  prior_amount: number;
  prior_installments: number;
  prior_contracts: number;
  average_installment: number;
}

export interface MonthlyIncomeUnscheduled {
  contract_id: string;
  contract_number: string;
  customer_name: string;
  currency: string;
  monthly_payment: number;
}

export interface MonthlyIncomeAnalysis {
  year: number;
  month: number;
  month_label: string;
  currencies: MonthlyIncomeCurrencySummary[];
  contracts: MonthlyIncomeContractRow[];
  /** Solo en mensualidades. */
  unscheduled?: {
    count: number;
    contracts: MonthlyIncomeUnscheduled[];
  };
  /** Solo en el corte HOA: lo que entró en el mes por fecha de pago. */
  received?: HoaMonthlyReceived[];
}

/** Cobrado en el mes por fecha de pago, separado por el mes al que corresponde la cuota. */
export interface HoaMonthlyReceived {
  currency: string;
  total: number;
  quotas: number;
  for_month: number;
  for_prior: number;
  for_future: number;
}

export function emptyHoaReceived(currency: string): HoaMonthlyReceived {
  return { currency, total: 0, quotas: 0, for_month: 0, for_prior: 0, for_future: 0 };
}

export function emptyCurrencySummary(currency: string): MonthlyIncomeCurrencySummary {
  return {
    currency,
    expected: 0,
    collected: 0,
    pending: 0,
    collection_pct: 0,
    contracts: 0,
    paid_contracts: 0,
    partial_contracts: 0,
    unpaid_contracts: 0,
    prior_only_contracts: 0,
    prior_amount: 0,
    prior_installments: 0,
    prior_contracts: 0,
    average_installment: 0,
  };
}
