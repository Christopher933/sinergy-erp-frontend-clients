export interface InvoiceRemissionsPayload {
  customer_id: number;
  order_ids: string[];
  uso_cfdi: string;
  metodo_pago: 'PUE' | 'PPD';
  forma_pago?: string;
  regimen_fiscal?: string;
}

export interface InvoiceRemissionsResult {
  id: string;
  folio: string;
  uuid: string | null;
  total: number;
  orders: string[];
}
