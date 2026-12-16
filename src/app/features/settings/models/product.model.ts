export interface Category {
  id: string;
  tenant_id?: string;
  name: string;
  description?: string | null;
  status: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
}

export interface SubCategory {
  id: string;
  tenant_id?: string;
  category_id: string;
  name: string;
  description?: string | null;
  status: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
}

export interface UoMCatalog {
  id: string;
  name: string;
  abbreviation: string;
  type?: string;
}

export interface UoM {
  id: string;
  product_id?: string;
  uom_catalog_id?: string;
  factor?: number;
  is_base?: boolean;
  parent_uom_id?: string | null;
  name?: string;
  abbreviation?: string;
  created_at?: string;
  updated_at?: string;
  uom?: UoMCatalog; // Relación con el catálogo
  uom_catalog?: UoMCatalog; // Alias por compatibilidad
  parent_uom?: UoM | null;
}

export interface UoMRelationship {
  id: string;
  product_id: string;
  source_uom_id: string;
  target_uom_id: string;
  conversion_factor: number;
  source_uom?: UoM;
  target_uom?: UoM;
  is_calculated?: boolean;
  created_at?: string;
}

export type VendorCostCurrency = 'MXN' | 'USD';

export interface VendorProductPrice {
  id: string;
  vendor_id: string;
  product_id: string;
  product_uom_id: string;
  cost: number;
  currency?: VendorCostCurrency | null;
  iva_percentage?: number;
  ieps_percentage?: number;
  subtotal?: number;
  iva_unit_total?: number;
  ieps_unit_total?: number;
  vendor?: {
    id: string;
    name: string;
    company_name?: string | null;
    rfc?: string;
  };
  product_uom?: {
    id: string;
    factor: number;
    is_base: boolean;
    uom: {
      id: string;
      name: string;
      description?: string;
    };
  };
  created_at?: string;
  updated_at?: string;
}

export interface ProductPhoto {
  id: string;
  product_id: string;
  s3_key: string;
  s3_bucket: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  alt_text?: string | null;
  display_order: number;
  is_primary: boolean;
  signed_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PriceList {
  id: string;
  tenant_id?: string;
  name: string;
  list_number?: number | null;
  margin_percent?: number | null;
  description?: string | null;
  is_default: boolean;
  is_margin_default?: boolean;
  is_active?: boolean;
  /** Razón social de la lista (null = todas las razones sociales). */
  fiscal_configuration_id?: string | null;
  razon_social?: string | null;
  valid_from?: string | null;
  valid_to?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProductPrice {
  id: string;
  price_list_id: string;
  product_id: string;
  product_uom_id: string;
  price: number;
  /** Moneda del precio. USD se cobra en pesos con el T.C. del día. */
  currency?: 'MXN' | 'USD';
  iva_percentage?: number;
  ieps_percentage?: number;
  subtotal?: number;
  iva_unit_total?: number;
  ieps_unit_total?: number;
  price_list?: PriceList;
  product_uom?: {
    id: string;
    factor: number;
    is_base: boolean;
    uom: {
      id: string;
      name: string;
      description?: string;
    };
  };
  created_at?: string;
  updated_at?: string;
}

export interface ProductAttributeValue {
  id: string;
  attribute_id: string;
  value: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProductAttribute {
  id: string;
  tenant_id?: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
  values?: ProductAttributeValue[];
}

export type ProductItemKind = 'goods' | 'service';

export interface Product {
  id: string;
  tenant_id?: string;
  sku: string;
  item_kind?: ProductItemKind;
  product_uom_id?: string;
  base_product_uom_id?: string;
  external_sku?: string | null;
  name: string;
  description?: string | null;
  /** Clave SAT. El API guarda `sat_clave`; el formulario usa `sat_code`. */
  sat_clave?: string | null;
  sat_code?: string | null;
  codigo_sat?: string | null;
  /** Descripción en la factura (CFDI). Vacía = nombre del producto. */
  invoice_description?: string | null;
  /** Sobre pedido: se maneja rara vez y se compra cuando lo piden (avisa a Compras). */
  is_special_order?: boolean;
  category_id?: string | null;
  subcategory_id?: string | null;
  base_uom_id?: string | null;
  is_active?: boolean;
  /** Se vende por medida (covers…): el POS pide la medida y cobra precio × medida. */
  sells_by_measure?: boolean;
  /** Se puede pesar en el punto de venta: al agregarlo en kilos se abre "Pesar". */
  sells_by_weight?: boolean;
  /** Tiene unidad de kilo (solo esos se pueden pesar). Viene en el listado. */
  has_weight_uom?: boolean;
  /** Medidas habilitadas, en la unidad base del producto (p. ej. pies). */
  measure_options?: number[] | null;
  /** Margen objetivo (%) sobre el costo promedio (pestaña Análisis). */
  target_margin_percent?: number | null;
  /** Ya tiene registros (cotizaciones, ventas/POS, compras, inventario…). */
  has_records?: boolean;
  /** Con registros el SKU ya no se puede cambiar. */
  sku_locked?: boolean;
  /** Dónde se usa: `[{ key, label: '2 órdenes de compra', count }]`. */
  record_usage?: ProductUsageSource[];
  created_at: string;
  updated_at: string;

  // Nested relations
  category?: Category | null;
  subcategory?: SubCategory | null;
  base_uom?: UoMCatalog | null;
  uoms?: UoM[];
  uom_relationships?: UoMRelationship[];
  vendor_prices?: VendorProductPrice[];
  vendor_costs?: VendorProductPrice[];
  photo?: string | null;
  photos?: ProductPhoto[];
  prices?: ProductPrice[];
  discounts?: ProductDiscount[];
}

export interface CreateProductDto {
  sku?: string;
  external_sku?: string;
  name: string;
  description?: string;
  sat_clave?: string;
  sat_code?: string;
  invoice_description?: string | null;
  is_special_order?: boolean;
  category_id?: string;
  subcategory_id?: string;
  item_kind?: ProductItemKind;
  base_uom_id?: string;
  base_uom_catalog_id?: string;
  sells_by_measure?: boolean;
  sells_by_weight?: boolean;
  measure_options?: number[];
  target_margin_percent?: number | null;
}

export interface ProductUsageSource {
  key: string;
  label: string;
  count: number;
}

/** Una fila para `PUT /tenant/products/:id/uoms` (guardar todas las unidades juntas). */
export interface SyncProductUomItem {
  id?: string | null;
  uom_catalog_id: string;
  factor: number;
  is_base: boolean;
  /** `uom_catalog.id` de la unidad padre. */
  parent_uom_id?: string | null;
}

export interface ProductDuplicateResult {
  product_id: string;
  source_product_id: string;
  source_deactivated: boolean;
  source_kept_active_reason: string | null;
}

export interface ProductAnalysisListPrice {
  price_list_id: string;
  price_list_name: string;
  label: string;
  list_margin_percent: number | null;
  price: number | null;
  actual_margin_percent: number | null;
}

export interface ProductAnalysisUom {
  product_uom_id: string;
  uom_name: string;
  factor: number;
  is_base: boolean;
  average_cost: number | null;
  last_cost: number | null;
  recommended_price: number | null;
  prices: ProductAnalysisListPrice[];
}

export interface ProductAnalysis {
  product_id: string;
  target_margin_percent: number | null;
  cost_source: 'purchases' | 'vendor_costs' | null;
  base_uom_name: string | null;
  average_cost: number | null;
  last_cost: number | null;
  last_purchase: { folio: string; purchased_at: string } | null;
  purchases: Array<{ folio: string; purchased_at: string; base_cost: number }>;
  uoms: ProductAnalysisUom[];
  empty_reason: string | null;
}

export interface UpdateProductDto extends Partial<CreateProductDto> {
  base_uom_id?: string | null;
}

export interface ProductListResponse {
  data: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ProductDisableImpact {
  is_active: boolean;
  has_inventory: boolean;
  lot_count: number;
  open_transfer_count: number;
  by_uom: Array<{ uom_name: string; quantity: string }>;
}

export interface ProductQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  name?: string;
  sku?: string;
  external_sku?: string;
  category_id?: string;
  subcategory_id?: string;
  is_active?: boolean;
  item_kind?: ProductItemKind;
  sort?: string;
  status?: string;
}

export interface ProductCatalogExportFilters {
  search?: string;
  sku?: string;
  category_id?: string;
  subcategory_id?: string;
  is_active?: boolean;
  item_kind?: ProductItemKind;
}

export interface VendorCatalogImportPreview {
  vendor_id: string;
  vendor_name: string;
  product_count: number;
  row_count: number;
  price_list_id?: string;
  price_list_name?: string;
}

export interface VendorCatalogImportError {
  row: number;
  sku: string;
  message: string;
}

export interface VendorCatalogImportResult {
  updated: number;
  created: number;
  skipped: number;
  costs_updated?: number;
  prices_updated?: number;
  prices_created?: number;
  errors: VendorCatalogImportError[];
}

export interface ProductAttributeQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  is_active?: boolean;
  include_values?: boolean;
}

export interface CategoryQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'active' | 'inactive';
}

export interface SubCategoryQueryParams {
  page?: number;
  limit?: number;
  category_id?: string;
  status?: 'active' | 'inactive';
}

export interface ConvertUoMRequest {
  quantity: number;
  from_uom_id: string;
  to_uom_id: string;
}

export interface ConvertUoMResponse {
  converted_quantity: number;
}

export interface CreatePriceListDto {
  name: string;
  fiscal_configuration_id?: string | null;
  list_number?: number | null;
  margin_percent?: number | null;
  description?: string;
  is_default?: boolean;
  is_margin_default?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
}

export interface CreateProductPriceDto {
  price_list_id: string;
  product_id: string;
  uom_id: string;
  price: number;
}

export interface CreateVendorPriceDto {
  vendor_id: string;
  product_id: string;
  uom_id: string;
  price: number;
}

export type ProductDiscountType = 'percentage' | 'fixed';

export interface ProductDiscount {
  id: string;
  product_id: string;
  name: string;
  discount_type: ProductDiscountType;
  value: number;
  product_uom_id: string | null;
  product_uom?: {
    id: string;
    uom: {
      id: string;
      name: string;
    };
  } | null;
  is_active: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateProductDiscountDto {
  name: string;
  discount_type: ProductDiscountType;
  value: number;
  product_uom_id?: string | null;
  is_active?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
}

export interface UpdateProductDiscountDto extends Partial<CreateProductDiscountDto> {}
