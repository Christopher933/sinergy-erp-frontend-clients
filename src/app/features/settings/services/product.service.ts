import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  Product, CreateProductDto, UpdateProductDto, ProductListResponse, ProductQueryParams,
  ProductDisableImpact,
  ProductCatalogExportFilters,
  VendorCatalogImportError,
  VendorCatalogImportPreview,
  VendorCatalogImportResult,
  Category, SubCategory, CategoryQueryParams, SubCategoryQueryParams,
  ProductPhoto, ProductPrice, PriceList, CreatePriceListDto, CreateProductPriceDto,
  VendorProductPrice, CreateVendorPriceDto,
  ProductDiscount, CreateProductDiscountDto, UpdateProductDiscountDto,
  ConvertUoMRequest, ConvertUoMResponse,
  UoMCatalog, ProductAttribute, ProductAttributeQueryParams, ProductAttributeValue,
  SyncProductUomItem, ProductDuplicateResult, ProductAnalysis
} from '../models/product.model';

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private api = environment.api;
  private http = inject(HttpClient);
  private router = inject(Router);

  // ─── Products ───────────────────────────────────────────────

  getProducts(params?: ProductQueryParams): Observable<ProductListResponse> {
    const httpParams: Record<string, string | number | boolean> = {};
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
          httpParams[key] = value as string | number | boolean;
        }
      }
    }

    return this.http.get<any>(`${this.api}/tenant/products`, { params: httpParams }).pipe(
      map(response => this.normalizeProductListResponse(response, params))
    );
  }

  private normalizeProductListResponse(
    response: any,
    params?: ProductQueryParams
  ): ProductListResponse {
    const defaultLimit = params?.limit ?? 20;

    if (Array.isArray(response)) {
      return {
        data: response,
        total: response.length,
        page: 1,
        limit: defaultLimit,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      };
    }

    const data = response?.data ?? [];
    const page = Number(response?.page) || params?.page || 1;
    const limit = Number(response?.limit) || params?.limit || defaultLimit;
    const total = Number(response?.total) || data.length;
    const totalPages =
      Number(response?.totalPages) || (total > 0 ? Math.ceil(total / limit) : 1);

    return {
      data,
      total,
      page,
      limit,
      totalPages,
      hasNext: response?.hasNext ?? page < totalPages,
      hasPrev: response?.hasPrev ?? page > 1,
    };
  }

  getProduct(id: string): Observable<Product> {
    return this.http.get<Product>(`${this.api}/tenant/products/${id}`);
  }

  getProductBySku(sku: string): Observable<Product> {
    return this.http.get<Product>(`${this.api}/tenant/products?sku=${sku}`).pipe(
      map((response: any) => {
        if (response.data && response.data.length > 0) {
          return response.data[0];
        }
        throw new Error('Product not found');
      })
    );
  }

  getProductsByCategory(categoryId: string): Observable<Product[]> {
    return this.http.get<any>(`${this.api}/tenant/products?category_id=${categoryId}`).pipe(
      map(response => response.data || response)
    );
  }

  getProductsBySubcategory(subcategoryId: string): Observable<Product[]> {
    return this.http.get<any>(`${this.api}/tenant/products?subcategory_id=${subcategoryId}`).pipe(
      map(response => response.data || response)
    );
  }

  createProduct(data: CreateProductDto): Observable<Product> {
    return this.http.post<unknown>(`${this.api}/tenant/products`, data).pipe(
      map((response) => this.unwrapProduct(response))
    );
  }

  /** Acepta el producto plano o envuelto en `{ data }` / `{ product }`. */
  private unwrapProduct(response: unknown): Product {
    const root =
      response && typeof response === 'object' ? (response as Record<string, unknown>) : {};
    const nestedCandidate = root['data'] ?? root['product'];
    const nested =
      nestedCandidate && typeof nestedCandidate === 'object' && !Array.isArray(nestedCandidate)
        ? (nestedCandidate as Record<string, unknown>)
        : root;
    const id = String(nested['id'] ?? '').trim();
    if (!id) {
      throw new Error('No se recibió el identificador del producto');
    }
    return { ...(nested as unknown as Product), id };
  }

  updateProduct(id: string, data: UpdateProductDto): Observable<Product> {
    return this.http.patch<Product>(`${this.api}/tenant/products/${id}`, data);
  }

  /** PRD-03: copia el producto con otro SKU y desactiva el original si se puede. */
  duplicateProduct(id: string, sku: string): Observable<ProductDuplicateResult> {
    return this.http.post<ProductDuplicateResult>(`${this.api}/tenant/products/${id}/duplicate`, { sku });
  }

  /** PRE-03: costo promedio, último costo, margen objetivo y precios por lista. */
  getProductAnalysis(id: string): Observable<ProductAnalysis> {
    return this.http.get<ProductAnalysis>(`${this.api}/tenant/products/${id}/analysis`);
  }

  getProductDisableImpact(id: string): Observable<ProductDisableImpact> {
    return this.http.get<ProductDisableImpact>(`${this.api}/tenant/products/${id}/disable-impact`);
  }

  updateProductStatus(
    id: string,
    isActive: boolean,
    writeOffInventory = false,
  ): Observable<Product> {
    const body: { is_active: boolean; write_off_inventory?: boolean } = { is_active: isActive };
    if (!isActive && writeOffInventory) {
      body.write_off_inventory = true;
    }
    return this.http.patch<Product>(`${this.api}/tenant/products/${id}/status`, body);
  }

  deleteProduct(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/${id}`);
  }

  exportProductCatalogExcel(
    filters: ProductCatalogExportFilters = {}
  ): Observable<{ blob: Blob; filename: string }> {
    let params = new HttpParams();
    const entries: [keyof ProductCatalogExportFilters, string | boolean | undefined][] = [
      ['search', filters.search],
      ['sku', filters.sku],
      ['category_id', filters.category_id],
      ['subcategory_id', filters.subcategory_id],
      ['is_active', filters.is_active],
      ['item_kind', filters.item_kind],
    ];

    for (const [key, value] of entries) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }

    return this.http
      .get(`${this.api}/tenant/products/export/excel`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          const filename =
            this.parseFilenameFromDisposition(disposition) ??
            `catalogo-productos-${new Date().toISOString().slice(0, 10)}.xlsx`;

          return { blob: response.body as Blob, filename };
        }),
        catchError((error) => this.handleCatalogExportError(error))
      );
  }

  private parseFilenameFromDisposition(header?: string): string | null {
    if (!header) {
      return null;
    }
    const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(header);
    if (utfMatch?.[1]) {
      try {
        return decodeURIComponent(utfMatch[1].trim());
      } catch {
        return utfMatch[1].trim();
      }
    }
    const match = /filename="([^"]+)"/i.exec(header) ?? /filename=([^;]+)/i.exec(header);
    return match?.[1]?.trim().replace(/^["']|["']$/g, '') ?? null;
  }

  private handleCatalogExportError(error: HttpErrorResponse): Observable<never> {
    if (error.status === 403) {
      return throwError(() => new Error('No tienes permiso para descargar el catálogo'));
    }
    if (error.status === 401) {
      this.router.navigate(['/login']);
      return throwError(() => new Error('Sesión expirada. Por favor, inicia sesión nuevamente.'));
    }

    if (error.error instanceof Blob) {
      return from(error.error.text()).pipe(
        switchMap((text) => {
          let message = '';
          try {
            const json = JSON.parse(text) as { message?: string | string[] };
            if (Array.isArray(json.message)) {
              message = json.message.join(', ');
            } else if (typeof json.message === 'string') {
              message = json.message;
            }
          } catch {
            // El cuerpo no es JSON
          }

          return throwError(() => new Error(message || 'No se pudo generar el catálogo'));
        })
      );
    }

    return throwError(() => new Error('No se pudo generar el catálogo'));
  }

  // ─── Product Attributes (Tenant) ────────────────────────────

  getProductAttributes(params?: ProductAttributeQueryParams): Observable<any> {
    return this.http.get<any>(`${this.api}/tenant/products/attributes`, { params: params as any });
  }

  getProductAttributeById(attributeId: string): Observable<ProductAttribute> {
    return this.http.get<ProductAttribute>(`${this.api}/tenant/products/attributes/${attributeId}`);
  }

  createProductAttribute(data: { name: string; description?: string; is_active?: boolean }): Observable<ProductAttribute> {
    return this.http.post<ProductAttribute>(`${this.api}/tenant/products/attributes`, data);
  }

  updateProductAttribute(attributeId: string, data: Partial<{ name: string; description: string; is_active: boolean }>): Observable<ProductAttribute> {
    return this.http.patch<ProductAttribute>(`${this.api}/tenant/products/attributes/${attributeId}`, data);
  }

  deleteProductAttribute(attributeId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/attributes/${attributeId}`);
  }

  createProductAttributeValue(attributeId: string, data: { value: string; is_active?: boolean }): Observable<ProductAttributeValue> {
    return this.http.post<ProductAttributeValue>(`${this.api}/tenant/products/attributes/${attributeId}/values`, data);
  }

  getProductAttributeValues(attributeId: string): Observable<any> {
    return this.http.get<any>(`${this.api}/tenant/products/attributes/${attributeId}/values`);
  }

  updateProductAttributeValue(attributeId: string, valueId: string, data: Partial<{ value: string; is_active: boolean }>): Observable<ProductAttributeValue> {
    return this.http.patch<ProductAttributeValue>(`${this.api}/tenant/products/attributes/${attributeId}/values/${valueId}`, data);
  }

  deleteProductAttributeValue(attributeId: string, valueId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/attributes/${attributeId}/values/${valueId}`);
  }

  // ─── Categories ─────────────────────────────────────────────

  getCategories(params?: CategoryQueryParams): Observable<{ data: Category[] }> {
    return this.http.get<{ data: Category[] }>(`${this.api}/tenant/categories`, { params: params as any });
  }

  getCategoryById(id: string): Observable<Category> {
    return this.http.get<Category>(`${this.api}/tenant/categories/${id}`);
  }

  createCategory(data: { name: string; description?: string; status?: string }): Observable<Category> {
    return this.http.post<Category>(`${this.api}/tenant/categories`, data);
  }

  updateCategory(id: string, data: Partial<{ name: string; description: string; status: string }>): Observable<Category> {
    return this.http.put<Category>(`${this.api}/tenant/categories/${id}`, data);
  }

  deleteCategory(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/categories/${id}`);
  }

  // ─── Subcategories ──────────────────────────────────────────

  getSubCategories(categoryId?: string, params?: SubCategoryQueryParams): Observable<{ data: SubCategory[] }> {
    const queryParams: any = { ...params };
    if (categoryId) {
      queryParams.category_id = categoryId;
    }
    return this.http.get<{ data: SubCategory[] }>(`${this.api}/tenant/subcategories`, { params: queryParams });
  }

  getSubCategoryById(id: string): Observable<SubCategory> {
    return this.http.get<SubCategory>(`${this.api}/tenant/subcategories/${id}`);
  }

  createSubCategory(data: { category_id: string; name: string; description?: string; status?: string }): Observable<SubCategory> {
    return this.http.post<SubCategory>(`${this.api}/tenant/subcategories`, data);
  }

  updateSubCategory(id: string, data: Partial<{ name: string; description: string; status: string }>): Observable<SubCategory> {
    return this.http.put<SubCategory>(`${this.api}/tenant/subcategories/${id}`, data);
  }

  deleteSubCategory(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/subcategories/${id}`);
  }

  // ─── UoM Catalog ────────────────────────────────────────────

  getUOMCatalog(params?: { limit?: number }): Observable<UoMCatalog[]> {
    const httpParams: Record<string, string> = {};
    if (params?.limit != null) {
      httpParams['limit'] = String(params.limit);
    }
    return this.http.get<any>(`${this.api}/uom-catalog`, { params: httpParams }).pipe(
      map(response => {
        // Handle paginated response with data property
        if (response && response.data && Array.isArray(response.data)) {
          return response.data;
        }
        // Handle direct array response
        if (Array.isArray(response)) {
          return response;
        }
        return [];
      })
    );
  }

  createUOMCatalogItem(data: any): Observable<any> {
    return this.http.post<any>(`${this.api}/uom-catalog`, data);
  }

  updateUOMCatalogItem(id: string, data: any): Observable<any> {
    return this.http.patch<any>(`${this.api}/uom-catalog/${id}`, data);
  }

  deleteUOMCatalogItem(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/uom-catalog/${id}`);
  }

  // ─── Product UoMs ───────────────────────────────────────────

  getAssignedUoMs(productId: string): Observable<any[]> {
    if (!productId?.trim()) {
      return of([]);
    }
    return this.http.get<any[]>(`${this.api}/tenant/products/${productId}/uoms`);
  }

  getUOMCatalogForProduct(productId: string): Observable<UoMCatalog[]> {
    return this.http.get<any>(`${this.api}/tenant/products/${productId}/uoms/catalog`).pipe(
      map((response) => {
        if (response && response.data && Array.isArray(response.data)) {
          return response.data;
        }
        if (Array.isArray(response)) {
          return response;
        }
        return [];
      })
    );
  }

  createUOM(productId: string, data: { uom_catalog_id: string; factor?: number; is_base?: boolean; parent_uom_id?: string | null }): Observable<any> {
    const id = productId?.trim();
    if (!id) {
      return throwError(() => new Error('Guarda el producto antes de asignar UOMs'));
    }
    return this.http.post<any>(`${this.api}/tenant/products/${id}/uoms`, data);
  }

  updateUOM(
    productId: string,
    uomId: string,
    data: { uom_catalog_id?: string; factor?: number; is_base?: boolean; parent_uom_id?: string | null }
  ): Observable<any> {
    const id = productId?.trim();
    if (!id || !uomId?.trim()) {
      return throwError(() => new Error('Guarda el producto antes de actualizar UOMs'));
    }
    return this.http.patch<any>(`${this.api}/tenant/products/${id}/uoms/${uomId}`, data);
  }

  /** Guarda todas las unidades del producto en una transacción (no borra las omitidas). */
  syncUOMs(productId: string, uoms: SyncProductUomItem[]): Observable<any[]> {
    const id = productId?.trim();
    if (!id) {
      return throwError(() => new Error('Guarda el producto antes de asignar unidades'));
    }
    return this.http.put<any[]>(`${this.api}/tenant/products/${id}/uoms`, { uoms });
  }

  deleteUOM(productId: string, uomId: string): Observable<void> {
    const id = productId?.trim();
    if (!id || !uomId?.trim()) {
      return throwError(() => new Error('Guarda el producto antes de eliminar UOMs'));
    }
    return this.http.delete<void>(`${this.api}/tenant/products/${id}/uoms/${uomId}`);
  }

  // ─── UoM Relationships / Conversions ────────────────────────

  getUOMRelationships(productId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.api}/tenant/products/${productId}/uoms/relationships`);
  }

  createUOMRelationship(productId: string, data: { source_uom_id: string; target_uom_id: string; conversion_factor: number }): Observable<any> {
    return this.http.post<any>(`${this.api}/tenant/products/${productId}/uoms/relationships`, data);
  }

  deleteUOMRelationship(productId: string, relationshipId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/${productId}/uoms/relationships/${relationshipId}`);
  }

  convertUoM(productId: string, data: ConvertUoMRequest): Observable<ConvertUoMResponse> {
    return this.http.post<ConvertUoMResponse>(`${this.api}/tenant/products/${productId}/uoms/convert`, data);
  }

  // ─── Product Photos ─────────────────────────────────────────

  getPhotos(productId: string): Observable<ProductPhoto[]> {
    return this.http.get<ProductPhoto[]>(`${this.api}/products/${productId}/photos`);
  }

  getPrimaryPhoto(productId: string): Observable<ProductPhoto> {
    return this.http.get<ProductPhoto>(`${this.api}/products/${productId}/photos/primary`);
  }

  uploadPhoto(productId: string, file: File, altText?: string): Observable<ProductPhoto> {
    const formData = new FormData();
    formData.append('file', file);
    if (altText) {
      formData.append('alt_text', altText);
    }
    return this.http.post<ProductPhoto>(`${this.api}/products/${productId}/photos`, formData);
  }

  uploadProductPhoto(productId: string, file: File): Observable<Product> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.api}/tenant/products/${productId}/photo`, formData).pipe(
      map((response) => {
        if (response?.data) return response.data as Product;
        return response as Product;
      })
    );
  }

  getPhotoSignedUrl(productId: string, photoId: string): Observable<{ signed_url: string }> {
    return this.http.get<{ signed_url: string }>(`${this.api}/products/${productId}/photos/${photoId}/signed-url`);
  }

  updatePhoto(productId: string, photoId: string, data: Partial<{ alt_text: string; is_primary: boolean }>): Observable<ProductPhoto> {
    return this.http.patch<ProductPhoto>(`${this.api}/products/${productId}/photos/${photoId}`, data);
  }

  reorderPhotos(productId: string, photoIds: string[]): Observable<void> {
    return this.http.post<void>(`${this.api}/products/${productId}/photos/reorder`, { photo_ids: photoIds });
  }

  deletePhoto(productId: string, photoId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/products/${productId}/photos/${photoId}`);
  }

  // ─── Price Lists ────────────────────────────────────────────

  getPriceLists(params?: { is_active?: boolean }): Observable<PriceList[]> {
    return this.http.get<any>(`${this.api}/tenant/price-lists`, { params: params as any }).pipe(
      map(response => {
        // Handle paginated response with data property
        if (response && response.data && Array.isArray(response.data)) {
          return response.data;
        }
        // Handle direct array response
        if (Array.isArray(response)) {
          return response;
        }
        return [];
      })
    );
  }

  getDefaultPriceList(): Observable<PriceList> {
    return this.http.get<PriceList>(`${this.api}/tenant/price-lists/default`);
  }

  /** Copia la lista con todos sus precios; `fiscal_configuration_id` = razón social de la copia. */
  duplicatePriceList(id: string, data: { name: string; fiscal_configuration_id?: string | null }): Observable<PriceList> {
    return this.http.post<PriceList>(`${this.api}/tenant/price-lists/${id}/duplicate`, data);
  }

  createPriceList(data: CreatePriceListDto): Observable<PriceList> {
    return this.http.post<PriceList>(`${this.api}/tenant/price-lists`, data);
  }

  updatePriceList(id: string, data: Partial<CreatePriceListDto>): Observable<PriceList> {
    return this.http.patch<PriceList>(`${this.api}/tenant/price-lists/${id}`, data);
  }

  deletePriceList(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/price-lists/${id}`);
  }

  // ─── Product Prices (Price Lists) ──────────────────────────

  getProductPrices(productId: string): Observable<ProductPrice[]> {
    return this.http.get<ProductPrice[]>(`${this.api}/tenant/products/${productId}/prices`);
  }

  getSpecificProductPrice(productId: string, priceId: string): Observable<ProductPrice> {
    return this.http.get<ProductPrice>(`${this.api}/tenant/products/${productId}/prices/${priceId}`);
  }

  createProductPrice(productId: string, data: { price_list_id: string; product_uom_id: string; price: number; currency?: 'MXN' | 'USD'; iva_percentage?: number; ieps_percentage?: number }): Observable<ProductPrice> {
    return this.http.post<ProductPrice>(`${this.api}/tenant/products/${productId}/prices`, data);
  }

  updateProductPrice(productId: string, priceId: string, data: { price?: number; currency?: 'MXN' | 'USD'; iva_percentage?: number; ieps_percentage?: number }): Observable<ProductPrice> {
    return this.http.patch<ProductPrice>(`${this.api}/tenant/products/${productId}/prices/${priceId}`, data);
  }

  deleteProductPrice(productId: string, priceId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/${productId}/prices/${priceId}`);
  }

  // ─── Vendor Product Prices ──────────────────────────────────

  // Métodos antiguos (deprecated)
  createVendorPrice(data: CreateVendorPriceDto): Observable<VendorProductPrice> {
    return this.http.post<VendorProductPrice>(`${this.api}/tenant/vendor-product-prices`, data);
  }

  getVendorPricesByProduct(productId: string): Observable<VendorProductPrice[]> {
    return this.http.get<VendorProductPrice[]>(`${this.api}/tenant/vendor-product-prices/products/${productId}`);
  }

  getVendorPricesByVendor(vendorId: string): Observable<VendorProductPrice[]> {
    return this.http.get<VendorProductPrice[]>(`${this.api}/tenant/vendor-product-prices/vendors/${vendorId}`);
  }

  getSpecificVendorPrice(vendorId: string, productId: string, uomId: string): Observable<VendorProductPrice> {
    return this.http.get<VendorProductPrice>(`${this.api}/tenant/vendor-product-prices/vendor/${vendorId}/product/${productId}/uom/${uomId}`);
  }

  updateVendorPrice(id: string, data: { price: number }): Observable<VendorProductPrice> {
    return this.http.patch<VendorProductPrice>(`${this.api}/tenant/vendor-product-prices/${id}`, data);
  }

  deleteVendorPrice(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/vendor-product-prices/${id}`);
  }

  // ─── Vendor Costs (New) ─────────────────────────────────────

  getVendorCosts(productId: string): Observable<VendorProductPrice[]> {
    return this.http.get<VendorProductPrice[]>(`${this.api}/tenant/products/${productId}/vendor-costs`);
  }

  getVendorCost(productId: string, costId: string): Observable<VendorProductPrice> {
    return this.http.get<VendorProductPrice>(`${this.api}/tenant/products/${productId}/vendor-costs/${costId}`);
  }

  createVendorCost(productId: string, data: { vendor_id: string; product_uom_id: string; cost: number; iva_percentage?: number; ieps_percentage?: number; currency: 'MXN' | 'USD' }): Observable<VendorProductPrice> {
    return this.http.post<VendorProductPrice>(`${this.api}/tenant/products/${productId}/vendor-costs`, data);
  }

  updateVendorCost(productId: string, costId: string, data: { cost?: number; iva_percentage?: number; ieps_percentage?: number; currency?: 'MXN' | 'USD' }): Observable<VendorProductPrice> {
    return this.http.patch<VendorProductPrice>(`${this.api}/tenant/products/${productId}/vendor-costs/${costId}`, data);
  }

  deleteVendorCost(productId: string, costId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/${productId}/vendor-costs/${costId}`);
  }

  // ─── Importación masiva de costos y precios por proveedor ───

  previewVendorCatalog(
    vendorId: string,
    priceListId: string
  ): Observable<VendorCatalogImportPreview> {
    return this.http
      .get<unknown>(`${this.api}/tenant/products/import/vendor-catalog/preview`, {
        params: { vendor_id: vendorId, price_list_id: priceListId },
      })
      .pipe(
        map((response) => this.unwrapVendorImportPreview(response)),
        catchError((error) =>
          this.mapVendorCatalogImportError(
            error,
            'Este proveedor no tiene productos con costo.'
          )
        )
      );
  }

  downloadVendorCatalogTemplate(
    vendorId: string,
    priceListId: string
  ): Observable<{ blob: Blob; filename: string }> {
    return this.downloadVendorImportTemplate(
      `${this.api}/tenant/products/import/vendor-catalog/template`,
      { vendor_id: vendorId, price_list_id: priceListId },
      'costos-precios-proveedor.xlsx',
      'Este proveedor no tiene productos con costo.'
    );
  }

  importVendorCatalog(
    vendorId: string,
    priceListId: string,
    file: File
  ): Observable<VendorCatalogImportResult> {
    const form = new FormData();
    form.append('file', file);
    form.append('vendor_id', vendorId);
    form.append('price_list_id', priceListId);
    return this.http
      .post<unknown>(`${this.api}/tenant/products/import/vendor-catalog`, form)
      .pipe(
        map((response) => this.unwrapVendorImportResult(response)),
        catchError((error) =>
          this.mapVendorCatalogImportError(error, 'No se pudo importar el archivo')
        )
      );
  }

  private downloadVendorImportTemplate(
    url: string,
    params: Record<string, string>,
    fallbackFilename: string,
    fallbackError: string
  ): Observable<{ blob: Blob; filename: string }> {
    return this.http
      .get(url, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => {
          const disposition = response.headers.get('content-disposition') ?? undefined;
          return {
            blob: response.body as Blob,
            filename: this.parseFilenameFromDisposition(disposition) ?? fallbackFilename,
          };
        }),
        catchError((error) => this.mapVendorCatalogImportError(error, fallbackError))
      );
  }

  private unwrapVendorImportPreview(response: unknown): VendorCatalogImportPreview {
    const raw = this.unwrapRecord(response);
    return {
      vendor_id: String(raw['vendor_id'] ?? ''),
      vendor_name: String(raw['vendor_name'] ?? ''),
      product_count: this.toFiniteNumber(raw['product_count']),
      row_count: this.toFiniteNumber(raw['row_count']),
      price_list_id: raw['price_list_id'] != null ? String(raw['price_list_id']) : undefined,
      price_list_name: raw['price_list_name'] != null ? String(raw['price_list_name']) : undefined,
    };
  }

  private unwrapVendorImportResult(response: unknown): VendorCatalogImportResult {
    const raw = this.unwrapRecord(response);
    return {
      updated: this.toFiniteNumber(raw['updated']),
      created: this.toFiniteNumber(raw['created']),
      skipped: this.toFiniteNumber(raw['skipped']),
      costs_updated: this.toFiniteNumber(raw['costs_updated']),
      prices_updated: this.toFiniteNumber(raw['prices_updated']),
      prices_created: this.toFiniteNumber(raw['prices_created']),
      errors: this.unwrapVendorImportErrors(raw['errors']),
    };
  }

  private unwrapVendorImportErrors(value: unknown): VendorCatalogImportError[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.map((item) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      return {
        row: this.toFiniteNumber(row['row']),
        sku: String(row['sku'] ?? ''),
        message: String(row['message'] ?? ''),
      };
    });
  }

  private unwrapRecord(response: unknown): Record<string, unknown> {
    if (!response || typeof response !== 'object') {
      return {};
    }
    const root = response as Record<string, unknown>;
    const nested = root['data'];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return nested as Record<string, unknown>;
    }
    return root;
  }

  private toFiniteNumber(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private mapVendorCatalogImportError(error: HttpErrorResponse, fallback: string): Observable<never> {
    if (error.status === 401) {
      this.router.navigate(['/login']);
      return throwError(() => new Error('Sesión expirada. Por favor, inicia sesión nuevamente.'));
    }
    if (error.status === 403) {
      return throwError(() => new Error('No tienes permiso para actualizar productos'));
    }
    if (error.status === 404) {
      return throwError(() => new Error('No encontrado'));
    }

    if (error.error instanceof Blob && typeof error.error.text === 'function') {
      return from(error.error.text()).pipe(
        switchMap((text) =>
          throwError(() => new Error(this.parseJsonErrorMessage(text) || fallback))
        )
      );
    }

    return throwError(() => new Error(this.parseJsonErrorMessage(error.error) || fallback));
  }

  private parseJsonErrorMessage(source: unknown): string {
    if (typeof source === 'string' && source.trim()) {
      try {
        return this.parseJsonErrorMessage(JSON.parse(source));
      } catch {
        return source.trim();
      }
    }
    if (!source || typeof source !== 'object') {
      return '';
    }
    const obj = source as { message?: string | string[]; error?: string };
    if (Array.isArray(obj.message)) {
      return obj.message.filter((item) => typeof item === 'string' && item.trim()).join(', ');
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error.trim();
    }
    return '';
  }

  // ─── Product Discounts ──────────────────────────────────────

  getProductDiscounts(productId: string): Observable<ProductDiscount[]> {
    return this.http.get<ProductDiscount[]>(`${this.api}/tenant/products/${productId}/discounts`);
  }

  getProductDiscount(productId: string, discountId: string): Observable<ProductDiscount> {
    return this.http.get<ProductDiscount>(`${this.api}/tenant/products/${productId}/discounts/${discountId}`);
  }

  createProductDiscount(productId: string, data: CreateProductDiscountDto): Observable<ProductDiscount> {
    return this.http.post<ProductDiscount>(`${this.api}/tenant/products/${productId}/discounts`, data);
  }

  updateProductDiscount(productId: string, discountId: string, data: UpdateProductDiscountDto): Observable<ProductDiscount> {
    return this.http.patch<ProductDiscount>(`${this.api}/tenant/products/${productId}/discounts/${discountId}`, data);
  }

  deleteProductDiscount(productId: string, discountId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/tenant/products/${productId}/discounts/${discountId}`);
  }

  // ─── Vendors ────────────────────────────────────────────────

  getVendors(params?: { is_active?: boolean }): Observable<any> {
    const status = params?.is_active === false ? 'inactive' : 'active';
    const pageSize = 100;

    const loadPage = (page: number, acc: unknown[]): Observable<unknown[]> =>
      this.http
        .get<any>(`${this.api}/tenant/vendors`, {
          params: { status, page, limit: pageSize } as any,
        })
        .pipe(
          switchMap((response) => {
            const rows = Array.isArray(response?.data)
              ? response.data
              : Array.isArray(response)
                ? response
                : [];
            const next = acc.concat(rows);
            const pageNum = Number(response?.page ?? page);
            const totalPages = Number(response?.totalPages ?? 0);
            const hasNext =
              response?.hasNext === true ||
              (typeof response?.total === 'number' && next.length < response.total) ||
              (totalPages > 0 && pageNum < totalPages) ||
              rows.length === pageSize;
            if (hasNext && rows.length > 0) {
              return loadPage(page + 1, next);
            }
            return of(next);
          })
        );

    return loadPage(1, []);
  }

  // ─── Inventory ──────────────────────────────────────────────

  checkInventoryMovements(productId: string): Observable<{ has_movements: boolean }> {
    // Use the correct inventory endpoint to check if product has movements
    return this.http.get<any[]>(`${this.api}/tenant/inventory/reports/by-product/${productId}`).pipe(
      map(movements => ({ has_movements: movements && movements.length > 0 }))
    );
  }

  getInventoryMovementsByProduct(productId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.api}/tenant/inventory/reports/by-product/${productId}`);
  }
}
