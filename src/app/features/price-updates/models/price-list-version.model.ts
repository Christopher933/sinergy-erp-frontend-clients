/** Contratos del API de versiones de listas de precio (`/tenant/price-updates/versions`). */

export type VersionStatus = 'draft' | 'published' | 'superseded';
export type VersionDisplayStatus = 'draft' | 'active' | 'expired' | 'superseded';
export type SheetFilter = 'all' | 'cost_changed' | 'price_changed' | 'no_purchase' | 'no_price';

export interface VersionSummary {
  id: string;
  number: number;
  name: string;
  status: VersionStatus;
  display_status: VersionDisplayStatus;
  valid_from: string | null;
  valid_to: string | null;
  notes: string | null;
  price_list_ids: string[];
  editable_list_ids: string[];
  product_count: number;
  changed_prices: number;
  changed_products: number;
  cost_changed: number;
  send_count: number;
  customers_sent: number;
  base_version: { id: string; name: string; number: number } | null;
  created_at: string;
  created_by_name: string | null;
  published_at: string | null;
  published_by_name: string | null;
  superseded_at: string | null;
}

export interface PriceListOption {
  id: string;
  name: string;
  list_number: number | null;
  margin_percent: number | null;
  label: string;
  /** Razón social de la lista (null = todas). */
  razon_social?: string | null;
}

export interface VersionListResponse {
  data: VersionSummary[];
  current_id: string | null;
  draft_id: string | null;
  price_lists: PriceListOption[];
}

export interface VersionList {
  id: string;
  name: string;
  list_number: number | null;
  margin_percent: number | null;
  label: string;
  is_active: boolean;
  /** Razón social de la lista (null = todas). */
  razon_social?: string | null;
  editable: boolean;
  price_count: number;
  changed_count: number;
}

export interface VersionStats {
  products: number;
  cost_changed: number;
  price_changed: number;
  no_purchase: number;
  no_price: number;
}

export interface VersionDetail {
  version: VersionSummary;
  lists: VersionList[];
  /** Listas activas que no están en el borrador. */
  available_lists?: PriceListOption[];
  stats: VersionStats;
}

/** Cambios de una lista desde el engrane (nombre y margen). */
export interface ListChange {
  name?: string;
  margin_percent?: number | null;
}

export interface VersionUom {
  id: string;
  name: string;
  factor: number;
  is_base: boolean;
}

export interface VersionPrice {
  price_list_id: string;
  product_uom_id: string;
  price: number;
  previous_price: number | null;
}

export interface PurchaseRef {
  folio: string;
  purchased_at: string;
}

export interface VersionRow {
  id: string;
  sku: string;
  code: string;
  name: string;
  is_active: boolean;
  uoms: VersionUom[];
  cost_1: number | null;
  cost_2: number | null;
  average_cost: number | null;
  average_is_manual: boolean;
  previous_average_cost: number | null;
  /** Precio actual del catálogo por lista y unidad (lo que hoy se vende). */
  current_prices?: { price_list_id: string; product_uom_id: string; price: number }[];
  cost_change_pct: number | null;
  purchase_1: PurchaseRef | null;
  purchase_2: PurchaseRef | null;
  prices: VersionPrice[];
}

export interface VersionSheet {
  data: VersionRow[];
  meta: { page: number; limit: number; total: number };
}

export interface Recipient {
  customer_id: string;
  name: string;
  email: string | null;
  additional_email: string | null;
  assigned: boolean;
  last_sent_at: string | null;
}

export interface SendLog {
  id: string;
  price_list_id: string;
  price_list_name: string | null;
  customer_id: string | null;
  customer_name: string | null;
  channel: 'email' | 'download';
  formats: string;
  to_email: string | null;
  subject: string | null;
  status: 'sent' | 'failed';
  error_message: string | null;
  sent_by_name: string | null;
  sent_at: string;
}

export interface SendResult {
  sent: number;
  failed: number;
  results: Array<{ email: string; customer_id: string | null; status: 'sent' | 'failed'; error: string | null }>;
}
