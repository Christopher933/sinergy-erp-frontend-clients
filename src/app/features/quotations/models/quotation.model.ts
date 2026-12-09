import { PosUserSummary } from '../../sales-orders/models/sales-order.model';

export type QuotationStatus = 'Creada' | 'Convertida' | 'Cancelada';
export type QuotationType = 'POS' | 'MANUAL';

export interface QuotationCustomer {
  id?: number;
  name?: string;
  lastname?: string;
  company_name?: string;
  display_name?: string;
  email?: string;
  fiscal_rfc?: string | null;
  fiscal_person_type?: string | null;
  is_walk_in?: boolean;
}

export interface QuotationLineItem {
  id?: string;
  product_id: string;
  product_uom_id: string;
  quantity: number | string;
  unit_price: number | string;
  discount_percentage?: number | string;
  product_discount_id?: string | null;
  line_subtotal?: number;
  line_discount_amount?: number;
  line_iva?: number;
  line_ieps?: number;
  line_total?: number;
  iva_percentage?: number | string;
  ieps_percentage?: number | string;
  /** Observación de la línea (VEN-03): se imprime en el PDF y pasa a la OV. */
  notes?: string | null;
  uom_name?: string;
  product?: { id: string; name: string; sku?: string; item_kind?: string; is_special_order?: boolean };
  applied_product_discount?: { id: string; name?: string } | null;
}

export interface QuotationDocument {
  id: string;
  document_type_name: string;
  document_name?: string;
  path: string;
  document_language?: string;
  uploaded_at?: string;
}

export interface Quotation {
  id: string;
  folio: string;
  quotation_type: QuotationType;
  general_status: QuotationStatus;
  total?: number | string;
  subtotal?: number | string;
  iva_total?: number | string;
  ieps_total?: number | string;
  discount_total?: number | string;
  global_discount_amount?: number | string;
  notes?: string | null;
  created_at?: string;
  expires_at?: string | null;
  quotation_expiration_days?: number | null;
  expected_delivery_date?: string;
  razon_social?: string | null;
  sucursal?: string | null;
  fiscal_razon_social?: string | null;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  warehouse_id?: string | null;
  customer_id?: number;
  seller_user_id?: string | null;
  global_discount_id?: string | null;
  customer?: QuotationCustomer;
  customer_display_name?: string;
  customer_summary?: QuotationCustomer;
  fiscal_configuration?: {
    id: string;
    razon_social?: string;
    rfc?: string;
    iva_enabled?: boolean | number;
    ieps_enabled?: boolean | number;
  } | null;
  billing_branch?: {
    id: string;
    code?: string;
    city?: string;
    state?: string;
  } | null;
  can_convert?: boolean;
  can_cancel?: boolean;
  can_edit?: boolean;
  can_edit_lines?: boolean;
  can_edit_notes?: boolean;
  can_send?: boolean;
  customer_email?: string | null;
  converted_to_sales_order_id?: string | null;
  converted_sales_order_folio?: string | null;
  cancel_blocked_reason?: string | null;
  advance_invoicing_enabled?: boolean;
  can_stamp_advance?: boolean;
  can_close_advance?: boolean;
  advance_case?: 'unknown' | 'products' | null;
  advance_stamp_environment?: 'demo' | 'production' | null;
  advance_requested_total?: number | string | null;
  amount_paid?: number | string;
  amount_pending?: number | string;
  advance_invoice?: {
    id: string;
    uuid?: string | null;
    series?: string | null;
    folio?: string | null;
    subtotal?: number;
    total?: number;
    stamp_status?: string;
    sat_status?: string | null;
    applied?: boolean;
  } | null;
  advance_payment?: {
    amount_mxn: number;
    payment_method: string;
    payment_method_label: string;
    shift_date: string | null;
  } | null;
  seller_user?: PosUserSummary | null;
  assigned_seller_user?: PosUserSummary | null;
  terminal_user?: PosUserSummary | null;
}

export interface QuotationEmail {
  id: string;
  to_email: string;
  cc?: string[];
  bcc?: string[];
  subject?: string;
  message?: string | null;
  sent_at?: string;
  sent_by?: {
    id?: string;
    first_name?: string;
    last_name?: string;
    display_name?: string | null;
  } | null;
}

export interface SendQuotationEmailPayload {
  to_email?: string;
  cc?: string[];
  bcc?: string[];
  subject?: string;
  message?: string;
}

export interface QuotationDetailPayload {
  header: Quotation;
  line_items: QuotationLineItem[];
  documents: QuotationDocument[];
  emails?: QuotationEmail[];
  discount_summary?: {
    line_discount_total?: number;
    global_discount_amount?: number;
    discount_total?: number;
  };
}

export interface QuotationFilters {
  search?: string;
  general_status?: string | string[];
  quotation_type?: QuotationType;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  created_from?: string;
  created_to?: string;
  assigned_seller_user_id?: string;
}

export interface QuotationFormData {
  fiscal_configuration_id: string;
  billing_branch_id?: string;
  warehouse_id?: string;
  customer_id?: number | string;
  expected_delivery_date: string;
  quotation_type?: QuotationType;
  seller_user_id?: string;
  notes?: string;
  global_discount_id?: string;
  line_items: Array<{
    product_id: string;
    product_uom_id: string;
    quantity: number;
    unit_price: number;
    discount_percentage?: number;
    product_discount_id?: string;
    iva_percentage?: number;
    ieps_percentage?: number;
    notes?: string | null;
  }>;
}

export interface ConvertQuotationResponse {
  quotation: { header?: Quotation } | QuotationDetailPayload;
  sales_order: {
    id: string;
    folio: string;
    general_status: string;
    payment_status?: string;
    sales_order_type?: string;
    total?: number | string;
    sent_to_pos_caja?: boolean;
    pos_daily_shift_id?: string | null;
  };
}
