/** Con qué trabaja el cliente por default. Al facturar se puede cambiar en cada orden. */
export type CustomerBillingClass = 'invoice_credit' | 'invoice_cash' | 'remission' | 'public';

export const CUSTOMER_BILLING_CLASSES: Array<{ value: CustomerBillingClass; label: string }> = [
  { value: 'invoice_credit', label: 'Factura crédito' },
  { value: 'invoice_cash', label: 'Factura contado' },
  { value: 'remission', label: 'Remisión' },
  { value: 'public', label: 'Factura público' },
];

export const CUSTOMER_BILLING_CLASS_LABELS = Object.fromEntries(
  CUSTOMER_BILLING_CLASSES.map(({ value, label }) => [value, label]),
) as Record<CustomerBillingClass, string>;
