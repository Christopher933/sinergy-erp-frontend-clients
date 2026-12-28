import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  TemplateRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, switchMap, tap, filter } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { FreightListsDialogComponent } from '../freight-lists-dialog/freight-lists-dialog.component';
import {
  BadgeDollarSign,
  Download,
  LucideAngularModule,
  Package,
  Plus,
  Ruler,
  Tags,
  Truck,
  Upload,
} from 'lucide-angular';
import { ProductService } from '../../services/product.service';
import { PosSettingsService } from '../../../pos/services/pos-settings.service';
import { Product, ProductCatalogExportFilters } from '../../models/product.model';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import {
  IColumn,
  IDatatableConfig,
  IPaginationEvent,
  ISortEvent,
} from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { ProductDetailModalComponent } from '../product-detail-modal/product-detail-modal.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { CategoriesDialogComponent } from '../categories-dialog/categories-dialog.component';
import { UomsDialogComponent } from '../uoms-dialog/uoms-dialog.component';
import { PriceListsDialogComponent } from '../price-lists-dialog/price-lists-dialog';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import {
  ProductCatalogExportDialogComponent,
  ProductCatalogExportDialogResult,
} from '../product-catalog-export-dialog/product-catalog-export-dialog.component';
import { ProductVendorImportDialogComponent } from '../product-vendor-import-dialog/product-vendor-import-dialog.component';
import { AuthService } from '../../../../core/services/auth.service';
import { SUBMODULES } from '../../../../core/config/submodules';
import { ToastService } from '../../../../core/services/toast.service';

type ItemKindFilter = '' | 'goods' | 'service';
type StatusFilter = '' | 'active' | 'inactive';
/** Báscula: se puede pesar / en kilo pero no se pesa. */
type WeighFilter = '' | 'yes' | 'no';

/**
 * Catálogo de productos y servicios (/products).
 * Estructura base de vistas: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 * Historial: src/app/features/settings/docs/UI_PRODUCT_LIST.md
 */
@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [
    CommonModule,
    DatatableWrapperComponent,
    SearchComponent,
    EmptyStageComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    LucideAngularModule,
  ],
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.scss'
})
export class ProductListComponent implements AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  readonly Plus = Plus;
  readonly Download = Download;
  readonly Upload = Upload;
  readonly Tags = Tags;
  readonly Ruler = Ruler;
  readonly Truck = Truck;
  readonly BadgeDollarSign = BadgeDollarSign;
  readonly Package = Package;

  /** Columnas opcionales: se ocultan en este orden cuando la tabla no cabe; su dato pasa a otra celda. */
  private static readonly COLLAPSE_ORDER = ['updated_at', 'external_sku', 'sat_clave', 'item_kind', 'sells_by_weight', 'category'];

  private static readonly ALL_COLUMNS: IColumn[] = [
    { name: 'Producto', prop: 'name', sortable: true, canAutoResize: true, width: 300 },
    { name: 'Tipo', prop: 'item_kind', sortable: true, canAutoResize: true, width: 100 },
    { name: 'Categoría', prop: 'category', sortable: false, canAutoResize: true, width: 180 },
    { name: 'Clave SAT', prop: 'sat_clave', sortable: true, canAutoResize: true, width: 105 },
    { name: 'SKU externo', prop: 'external_sku', sortable: true, canAutoResize: true, width: 130 },
    { name: 'Actualizado', prop: 'updated_at', sortable: true, canAutoResize: true, width: 105 },
    { name: 'Báscula', prop: 'sells_by_weight', sortable: true, canAutoResize: true, width: 110 },
    { name: 'Estado', prop: 'is_active', sortable: true, canAutoResize: true, width: 125 },
    { name: '', prop: 'go', sortable: false, canAutoResize: false, width: 36 },
  ];

  /** Las celdas renderizadas salen más anchas que el ancho configurado (padding, etiquetas). */
  private static readonly RENDER_SLACK = 1.14;

  private readonly host = inject(ElementRef<HTMLElement>);
  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set(['sells_by_weight']));
  private readonly posSettings = inject(PosSettingsService);
  /** Columna y filtro Báscula solo si la organización pesa en el POS (Configuración › Punto de venta). */
  readonly weighEnabled = this.posSettings.weighEnabled;
  private lastBodyWidth = 0;
  /** Productos cuyo "se puede pesar" se está guardando desde la lista. */
  readonly savingWeigh = signal<ReadonlySet<string>>(new Set());

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: ProductListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron productos' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly search = signal('');
  readonly itemKindFilter = signal<ItemKindFilter>('');
  readonly statusFilter = signal<StatusFilter>('');
  readonly weighFilter = signal<WeighFilter>('');
  currentSort: ISortEvent | null = null;

  readonly itemKindOptions: { value: ItemKindFilter; label: string }[] = [
    { value: '', label: 'Todos los tipos' },
    { value: 'goods', label: 'Productos' },
    { value: 'service', label: 'Servicios' },
  ];

  readonly statusOptions: { value: StatusFilter; label: string }[] = [
    { value: '', label: 'Todos los estados' },
    { value: 'active', label: 'Activos' },
    { value: 'inactive', label: 'Deshabilitados' },
  ];

  readonly weighOptions: { value: WeighFilter; label: string }[] = [
    { value: '', label: 'Báscula: todos' },
    { value: 'yes', label: 'Se pesan' },
    { value: 'no', label: 'En kilo sin pesar' },
  ];

  readonly activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.search().trim();
    if (term) {
      chips.push({
        key: 'search',
        label: term.toLowerCase().startsWith('ext:') ? `SKU externo: ${term.slice(4).trim()}` : `Búsqueda: ${term}`,
      });
    }
    const kind = this.itemKindFilter();
    if (kind) chips.push({ key: 'item_kind', label: kind === 'service' ? 'Servicios' : 'Productos' });
    const status = this.statusFilter();
    if (status) chips.push({ key: 'status', label: status === 'inactive' ? 'Deshabilitados' : 'Activos' });
    const weigh = this.weighFilter();
    if (weigh) chips.push({ key: 'weigh', label: weigh === 'yes' ? 'Se pesan' : 'En kilo sin pesar' });
    return chips;
  });

  readonly totalPages = computed(() => {
    const config = this.table_config();
    return Math.max(1, Math.ceil((config.totalResults ?? 0) / (config.limit || 20)));
  });

  /** Celda activa de la tira: "deshabilitados" o el tipo (sin filtro de estado "activos"). */
  readonly activeStatKey = computed<string | null>(() => {
    if (this.statusFilter() === 'inactive') return 'inactive';
    if (this.statusFilter()) return null;
    return this.itemKindFilter() || null;
  });

  /**
   * Tira de números solo con lo que ya trae la respuesta (sin llamadas extra): el total
   * del API va en la celda que coincide con el filtro; la última resume la página visible.
   */
  readonly stats = computed<StatStripItem[]>(() => {
    const config = this.table_config();
    const loading = !!config.loading;
    const total = config.totalResults ?? 0;
    const active = this.activeStatKey();
    const exact =
      !this.search().trim() &&
      !this.weighFilter() &&
      this.statusFilter() !== 'active' &&
      !(this.statusFilter() === 'inactive' && this.itemKindFilter());
    const countFor = (key: string | null) => (!loading && exact && active === key ? total : null);
    const rows = (config.rows ?? []) as Product[];
    const withPhoto = rows.filter((row) => !!row.photo).length;
    const noCategory = rows.filter((row) => !row.category?.name).length;
    const inactive = rows.filter((row) => row.is_active === false).length;

    return [
      { key: null, label: 'Catálogo', count: countFor(null), meta: 'Productos y servicios', hint: 'Ver todo el catálogo' },
      { key: 'goods', label: 'Productos', count: countFor('goods'), meta: 'Bienes con inventario', hint: 'Filtrar solo productos' },
      { key: 'service', label: 'Servicios', count: countFor('service'), meta: 'Sin inventario', hint: 'Filtrar solo servicios' },
      {
        key: 'inactive',
        label: 'Deshabilitados',
        count: countFor('inactive'),
        meta: 'Fuera de venta y compra',
        hint: 'Filtrar productos deshabilitados',
        tone: 'late',
      },
      {
        key: 'page',
        label: 'En esta página',
        count: loading ? null : rows.length,
        meta: rows.length ? `${withPhoto} con foto · ${noCategory} sin categoría` : 'Sin registros',
        hint: rows.length
          ? `${withPhoto} con foto, ${noCategory} sin categoría, ${inactive} deshabilitados (solo la página visible)`
          : null,
        clickable: false,
      },
    ];
  });

  private destroy$ = new Subject<void>();
  private lastQueryParams = '';

  /** Etiqueta Sobre pedido solo si el módulo está prendido para la organización. */
  get canSeeFreight(): boolean {
    return this.authService.hasFeature(SUBMODULES.productFreight);
  }

  get canSeeSpecialOrder(): boolean {
    return this.authService.hasFeature(SUBMODULES.specialOrders);
  }

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private productService: ProductService,
    private dialog: MatDialog,
    private authService: AuthService,
    private toast: ToastService
  ) {
    this.route.queryParams.pipe(
      takeUntil(this.destroy$),
      filter((query) => {
        const queryString = JSON.stringify(query);
        if (queryString === this.lastQueryParams) {
          return false;
        }
        this.lastQueryParams = queryString;
        return true;
      }),
      tap((query) => {
        const openId = query?.['open'];
        if (openId && openId !== this.openedFromLink) {
          this.openedFromLink = String(openId);
          const tab = query?.['tab'];
          setTimeout(() => this.openProductFromLink(String(openId), typeof tab === 'string' ? tab : undefined));
        }
        this.search.set(query?.['search'] ?? '');
        const kind = query?.['item_kind'];
        this.itemKindFilter.set(kind === 'goods' || kind === 'service' ? kind : '');
        const status = query?.['status'];
        this.statusFilter.set(status === 'active' || status === 'inactive' ? status : '');
        const weigh = query?.['weigh'];
        this.weighFilter.set(weigh === 'yes' || weigh === 'no' ? weigh : '');

        const page = query?.['page'] ? Number(query['page']) : 1;
        const limit = query?.['limit'] ? Number(query['limit']) : 20;

        this.table_config.update(c => ({
          ...c,
          page: Number.isNaN(page) ? 1 : page,
          limit: Number.isNaN(limit) ? 20 : limit,
        }));
      }),
      switchMap(() => {
        this.table_config.update(c => ({ ...c, loading: true }));
        return this.productService.getProducts(this.buildQueryParams());
      })
    ).subscribe({
      next: (res) => this.applyProductsResponse(res),
      error: (error) => this.handleLoadError(error),
    });
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.fitColumns(body.clientWidth));
    this.resizeObserver.observe(body);
    void this.posSettings.load().then(() => this.fitColumns(this.lastBodyWidth || body.clientWidth));
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  private fitColumns(available: number): void {
    if (!available) return;
    this.lastBodyWidth = available;
    const hidden = new Set<string>(this.weighEnabled() ? [] : ['sells_by_weight']);
    const widthOf = () =>
      ProductListComponent.ALL_COLUMNS
        .filter((column) => !hidden.has(column.prop))
        .reduce((sum, column) => sum + (column.width ?? 0), 0) * ProductListComponent.RENDER_SLACK;
    for (const prop of ProductListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: ProductListComponent.ALL_COLUMNS.filter((column) => !hidden.has(column.prop)),
    }));
  }

  loadProducts() {
    this.table_config.update(c => ({ ...c, loading: true }));
    this.productService.getProducts(this.buildQueryParams()).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => this.applyProductsResponse(res),
      error: (error) => this.handleLoadError(error),
    });
  }

  private buildQueryParams() {
    const config = this.table_config();
    const page = Number.isNaN(config.page) ? 1 : config.page;
    const limit = Number.isNaN(config.limit) ? 20 : config.limit;
    const params: Record<string, string | number | boolean> = { page, limit };

    const normalizedSearch = this.search().trim();
    if (normalizedSearch) {
      // ext:ERP-123 => filtra por external_sku exacto
      if (normalizedSearch.toLowerCase().startsWith('ext:')) {
        const externalSku = normalizedSearch.slice(4).trim();
        if (externalSku) {
          params['external_sku'] = externalSku;
        }
      } else {
        params['search'] = normalizedSearch;
      }
    }

    const kind = this.itemKindFilter();
    if (kind) {
      params['item_kind'] = kind;
    }

    if (this.statusFilter() === 'active') {
      params['is_active'] = true;
    } else if (this.statusFilter() === 'inactive') {
      params['is_active'] = false;
    }

    const weigh = this.weighFilter();
    if (weigh) {
      params['weigh'] = weigh;
    }

    return params;
  }

  private applyProductsResponse(res: { data: Product[]; total: number; page: number; limit: number; totalPages: number; hasNext: boolean }) {
    this.table_config.update(c => ({
      ...c,
      rows: res.data ?? [],
      totalResults: res.total ?? 0,
      page: res.page ?? c.page,
      limit: res.limit ?? c.limit,
      hasNext: res.hasNext ?? (res.page < res.totalPages),
      loading: false,
    }));
  }

  private handleLoadError(error: unknown) {
    console.error('Error loading products:', error);
    this.table_config.update(c => ({
      ...c,
      rows: [],
      totalResults: 0,
      hasNext: false,
      loading: false,
    }));
    this.toast.notify({ message: 'Error al cargar productos', type: 'error', duration: 5000 });
  }

  onPageChange(event: IPaginationEvent) {
    this.navigateList(event.page, { limit: event.limit });
  }

  /** Paginación de las tarjetas (< 1280px). */
  goToPage(page: number): void {
    this.onPageChange({ page, limit: this.table_config().limit ?? 20 });
  }

  onSearchChange(searchTerm: string) {
    this.search.set(searchTerm ?? '');
    this.navigateList(1);
  }

  itemKindLabel(kind: string | undefined): string {
    return kind === 'service' ? 'Servicio' : 'Producto';
  }

  /** Línea secundaria: SKU y, si su columna se ocultó, tipo y SKU externo. */
  productSubline(item: Product): string {
    const parts = [item.sku || 'Sin SKU'];
    if (!this.showColumn('item_kind')) parts.push(this.itemKindLabel(item.item_kind));
    if (!this.showColumn('external_sku') && item.external_sku) parts.push(`Ext ${item.external_sku}`);
    return parts.join(' · ');
  }

  /** Línea gris de la tarjeta móvil: categoría · subcategoría · SKU externo. */
  cardMeta(item: Product): string {
    const parts = [item.category?.name || 'Sin categoría'];
    if (item.subcategory?.name) parts.push(item.subcategory.name);
    if (item.external_sku) parts.push(`Ext ${item.external_sku}`);
    return parts.join(' · ');
  }

  satCode(item: Product): string {
    return item.sat_clave || item.sat_code || item.codigo_sat || '';
  }

  onItemKindChange(value: string): void {
    this.itemKindFilter.set(value === 'goods' || value === 'service' ? value : '');
    this.navigateList(1);
  }

  onWeighChange(value: string): void {
    this.weighFilter.set(value === 'yes' || value === 'no' ? value : '');
    this.navigateList(1);
  }

  isSavingWeigh(id: string): boolean {
    return this.savingWeigh().has(id);
  }

  /** Prende/apaga "Se puede pesar" desde la lista (sin abrir el producto). */
  toggleWeigh(item: Product, event: Event): void {
    event.stopPropagation();
    if (!this.canUpdateCatalog || !item.has_weight_uom || this.isSavingWeigh(item.id)) return;
    const enabled = !item.sells_by_weight;
    this.savingWeigh.update((set) => new Set(set).add(item.id));
    this.productService.updateProduct(item.id, { sells_by_weight: enabled }).subscribe({
      next: () => {
        this.setRowWeigh(item.id, enabled);
        this.weighSaved(item.id);
      },
      error: (error) => {
        this.weighSaved(item.id);
        this.toast.notify({ message: error?.error?.message || 'No se pudo guardar', type: 'error', duration: 5000 });
      },
    });
  }

  private setRowWeigh(id: string, enabled: boolean): void {
    this.table_config.update((config) => ({
      ...config,
      rows: (config.rows as Product[]).map((row) => (row.id === id ? { ...row, sells_by_weight: enabled } : row)),
    }));
  }

  private weighSaved(id: string): void {
    this.savingWeigh.update((set) => {
      const next = new Set(set);
      next.delete(id);
      return next;
    });
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value === 'active' || value === 'inactive' ? value : '');
    this.navigateList(1);
  }

  /** Clic en una celda de la tira: atajo de tipo o de deshabilitados. */
  onStatSelect(key: string | null): void {
    if (key === 'inactive') {
      this.itemKindFilter.set('');
      this.statusFilter.set('inactive');
    } else {
      this.itemKindFilter.set(key === 'goods' || key === 'service' ? key : '');
      this.statusFilter.set('');
    }
    this.navigateList(1);
  }

  get canExportCatalog(): boolean {
    return (
      this.authService.hasEntityPermission('Product', 'Export') ||
      this.authService.hasPermission('products:Export')
    );
  }

  get canUpdateCatalog(): boolean {
    return (
      this.authService.hasEntityPermission('Product', 'Update') ||
      this.authService.hasPermission('products:Update')
    );
  }

  openCatalogExportDialog(): void {
    this.dialog
      .open(ProductCatalogExportDialogComponent, {
        width: '440px',
        maxWidth: '95vw',
        autoFocus: false,
        data: this.buildExportFilters(),
      })
      .afterClosed()
      .subscribe((result: ProductCatalogExportDialogResult | undefined) => {
        if (result?.downloaded) {
          this.toast.success('Catálogo descargado');
        }
      });
  }

  openVendorImportDialog(): void {
    this.dialog.open(ProductVendorImportDialogComponent, {
      width: '520px',
      maxWidth: '95vw',
      autoFocus: false,
    });
  }

  private buildExportFilters(): ProductCatalogExportFilters {
    const filters: ProductCatalogExportFilters = {};
    const normalizedSearch = this.search().trim();
    if (normalizedSearch && !normalizedSearch.toLowerCase().startsWith('ext:')) {
      filters.search = normalizedSearch;
    }
    const kind = this.itemKindFilter();
    if (kind) {
      filters.item_kind = kind;
    }
    if (this.statusFilter() === 'active') {
      filters.is_active = true;
    } else if (this.statusFilter() === 'inactive') {
      filters.is_active = false;
    }
    return filters;
  }

  removeChip(key: string): void {
    if (key === 'search') this.search.set('');
    if (key === 'item_kind') this.itemKindFilter.set('');
    if (key === 'status') this.statusFilter.set('');
    if (key === 'weigh') this.weighFilter.set('');
    this.navigateList(1);
  }

  clearFilters(): void {
    this.search.set('');
    this.itemKindFilter.set('');
    this.statusFilter.set('');
    this.weighFilter.set('');
    this.navigateList(1);
  }

  private navigateList(page: number, extra: { limit?: number } = {}): void {
    const queryParams: Record<string, string | number | null> = {
      page,
      search: this.search().trim() || null,
      item_kind: this.itemKindFilter() || null,
      status: this.statusFilter() || null,
      weigh: this.weighFilter() || null,
    };
    if (extra.limit != null) {
      queryParams['limit'] = extra.limit;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  onSortChange(event: ISortEvent) {
    this.currentSort = event;
    this.sortProducts();
  }

  private sortProducts() {
    if (!this.currentSort || !this.currentSort.direction) {
      // Sin orden: recargar los datos originales
      this.loadProducts();
      return;
    }

    const sortedRows = [...this.table_config().rows];
    const { prop } = this.currentSort.column;
    const { direction } = this.currentSort;

    sortedRows.sort((a: any, b: any) => {
      const aValue = a[prop];
      const bValue = b[prop];

      // Nulos al final
      if (aValue === null || aValue === undefined) {
        return 1;
      }
      if (bValue === null || bValue === undefined) {
        return -1;
      }

      if (aValue < bValue) {
        return direction === 'asc' ? -1 : 1;
      }
      if (aValue > bValue) {
        return direction === 'asc' ? 1 : -1;
      }
      return 0;
    });

    this.table_config.update(c => ({
      ...c,
      rows: sortedRows
    }));
  }

  openCreateProductModal() {
    const dialogRef = this.dialog.open(ProductDetailModalComponent, {
      ...PRODUCT_DETAIL_DIALOG_CONFIG,
      disableClose: true,
      data: { product: null, isNew: true }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadProducts();
      }
    });
  }

  /** Producto abierto por liga (?open=id), p. ej. "Ver producto" desde una orden de compra. */
  private openedFromLink: string | null = null;

  private openProductFromLink(id: string, tab?: string): void {
    const dialogRef = this.dialog.open(ProductDetailModalComponent, {
      ...PRODUCT_DETAIL_DIALOG_CONFIG,
      disableClose: true,
      data: { product: { id }, isNew: false, ...(tab ? { initialTab: tab } : {}) },
    });
    dialogRef.afterClosed().subscribe((result) => {
      this.router.navigate([], { relativeTo: this.route, queryParams: { open: null, tab: null }, queryParamsHandling: 'merge', replaceUrl: true });
      if (result) this.loadProducts();
    });
  }

  viewDetail(event: any) {
    const product = event.data || event;
    const dialogRef = this.dialog.open(ProductDetailModalComponent, {
      ...PRODUCT_DETAIL_DIALOG_CONFIG,
      disableClose: true,
      data: { product }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadProducts();
      }
    });
  }

  deleteProduct(product: Product, event: Event) {
    event.stopPropagation();

    const dialogRef = this.dialog.open(AlertDialogComponent, {
      width: '400px',
      data: {
        title: 'Eliminar producto',
        message: `¿Eliminar "${product.name}"? Esta acción no se puede deshacer.`,
        text_accept: 'Eliminar',
        text_cancel: 'Cancelar',
        type: 'danger'
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.productService.deleteProduct(product.id).subscribe({
          next: () => {
            this.toast.notify({
              message: 'Producto eliminado correctamente',
              type: 'success',
              duration: 3000,
            });
            this.loadProducts();
          },
          error: (error) => {
            this.toast.notify({
              message: error.error?.message || 'Error al eliminar producto',
              type: 'error',
              duration: 5000,
            });
          }
        });
      }
    });
  }

  openCategoriesDialog() {
    this.dialog.open(CategoriesDialogComponent, {
      width: '600px',
      height: '600px',
      disableClose: false
    });
  }

  openUOMsDialog() {
    this.dialog.open(UomsDialogComponent, {
      width: '600px',
      height: '600px',
      disableClose: false
    });
  }

  openFreightListsDialog(): void {
    this.dialog.open(FreightListsDialogComponent, { width: '960px', maxWidth: '96vw', height: '640px', autoFocus: false });
  }

  openPriceListsDialog() {
    this.dialog.open(PriceListsDialogComponent, {
      width: '960px',
      maxWidth: '96vw',
      height: '600px',
      disableClose: false
    });
  }
}
