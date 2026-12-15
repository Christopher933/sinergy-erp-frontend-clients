/** Qué lleva el ticket del punto de venta (misma forma que el backend, pos-ticket-options.util). */
export interface PosTicketOptions {
  header_text: string;
  show_rfc: boolean;
  show_date: boolean;
  show_address: boolean;
  show_phone: boolean;
  show_column_headers: boolean;
  show_quantity_price: boolean;
  show_totals_breakdown: boolean;
  show_payments: boolean;
  show_counts: boolean;
  show_sale_info: boolean;
  show_customer: boolean;
  show_notes: boolean;
  footer_text: string;
  show_invoice_qr: boolean;
  /** Letra en negrita en todo el ticket. */
  text_bold: boolean;
  /** Letra alta (doble alto, mismo ancho). */
  text_tall: boolean;
}

export interface PosTicketSavedLevel {
  scope_key: string;
  fiscal_configuration_id: string | null;
  billing_branch_id: string | null;
  options: Partial<PosTicketOptions>;
  updated_at: string;
}

export interface PosTicketSettingsOverview {
  defaults: PosTicketOptions;
  presets: { full: PosTicketOptions; short: PosTicketOptions };
  fiscal_configurations: { id: string; razon_social: string }[];
  branches: { id: string; name: string; city: string | null; fiscal_configuration_id: string }[];
  saved: PosTicketSavedLevel[];
  effective: {
    org: PosTicketOptions;
    fiscal: Record<string, PosTicketOptions>;
    branch: Record<string, PosTicketOptions>;
  };
}

/** Nivel que se edita: organización, una razón social o una sucursal. */
export interface PosTicketScope {
  kind: 'org' | 'fiscal' | 'branch';
  id: string | null;
  fiscal_configuration_id: string | null;
}

/** Interruptores de la pantalla, agrupados como se imprimen. */
export const TICKET_TOGGLE_GROUPS: { title: string; items: { key: keyof PosTicketOptions; label: string; hint?: string }[] }[] = [
  {
    title: 'Letra',
    items: [
      { key: 'text_bold', label: 'Negrita', hint: 'Más gruesa; útil si sale delgada' },
      { key: 'text_tall', label: 'Letra alta', hint: 'Más grande sin perder columnas; usa más papel' },
    ],
  },
  {
    title: 'Encabezado',
    items: [
      { key: 'show_rfc', label: 'RFC' },
      { key: 'show_date', label: 'Fecha y hora' },
      { key: 'show_address', label: 'Dirección de la sucursal' },
      { key: 'show_phone', label: 'Teléfono' },
    ],
  },
  {
    title: 'Productos',
    items: [
      { key: 'show_column_headers', label: 'Encabezados de columnas' },
      { key: 'show_quantity_price', label: 'Cantidad y precio unitario', hint: 'Apagado: nombre y precio del renglón' },
    ],
  },
  {
    title: 'Totales y pago',
    items: [
      { key: 'show_totals_breakdown', label: 'Subtotal y descuentos', hint: 'El total siempre sale' },
      { key: 'show_payments', label: 'Forma de pago y cambio' },
      { key: 'show_counts', label: 'Renglones y cantidad' },
    ],
  },
  {
    title: 'Pie',
    items: [
      { key: 'show_sale_info', label: 'Caja, recibo, cajero y vendedor' },
      { key: 'show_customer', label: 'Cliente' },
      { key: 'show_notes', label: 'Observaciones' },
      { key: 'show_invoice_qr', label: 'Factura tu compra (QR y folio)' },
    ],
  },
];
