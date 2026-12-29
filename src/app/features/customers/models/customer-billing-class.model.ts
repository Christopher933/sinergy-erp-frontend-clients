/** Con qué trabaja el cliente. De aquí parte Facturación. */
export type CustomerBillingClass =
  | 'invoice_credit'
  | 'invoice_cash'
  | 'remission_credit'
  | 'remission_cash'
  | 'public_credit'
  | 'public_cash';

export const CUSTOMER_BILLING_CLASSES: Array<{ value: CustomerBillingClass; label: string }> = [
  { value: 'invoice_credit', label: 'Factura crédito' },
  { value: 'invoice_cash', label: 'Factura contado' },
  { value: 'remission_credit', label: 'Remisión crédito' },
  { value: 'remission_cash', label: 'Remisión contado' },
  { value: 'public_credit', label: 'Factura público crédito' },
  { value: 'public_cash', label: 'Factura público contado' },
];

export const CUSTOMER_BILLING_CLASS_LABELS = Object.fromEntries(
  CUSTOMER_BILLING_CLASSES.map(({ value, label }) => [value, label]),
) as Record<CustomerBillingClass, string>;
