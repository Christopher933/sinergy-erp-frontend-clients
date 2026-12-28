export type ComplementState = 'live' | 'cancelling' | 'cancelled';
export type ComplementContent = 'all' | 'pdf' | 'xml' | 'excel';

export interface PaymentComplementDocument {
  uuid: string;
  folio: string;
  installment: number;
  paid: number;
  balance: number;
  currency: string;
}

/** Complemento de pago (CEP) timbrado, venga de cobranza, de caja o de la orden. */
export interface PaymentComplement {
  id: string;
  issued_at: string;
  folio: string;
  uuid: string | null;
  issuer_rfc: string;
  customer: string;
  rfc: string;
  payment_date: string;
  /** Claves SAT de forma de pago. */
  methods: string[];
  reference: string;
  amount: number;
  currency: string;
  state: ComplementState;
  demo: boolean;
  documents: PaymentComplementDocument[];
}

export interface ComplementQuery {
  date_from: string;
  date_to: string;
  fiscal_configuration_id?: string;
  search?: string;
  state?: 'live' | 'cancelled';
}
