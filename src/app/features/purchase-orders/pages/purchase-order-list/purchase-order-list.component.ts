import { AfterViewInit, Component, DestroyRef, ElementRef, OnDestroy, OnInit, inject, signal, computed, viewChild, ViewChild, TemplateRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import {
  PurchaseOrder,
  OrderStatus,
  PaymentStatus,
  PaymentCurrency,
  PurchaseOrderListStats,
  emptyPurchaseOrderListStats,
  normalizePurchaseOrderListStats,
} from '../../models/purchase-order.model';
import { OrderFilters, PaginationParams } from '../../models/filters.model';
import {
  getPurchaseOrderListBranchLabel,
  getPurchaseOrderListFiscalLabel,
  getPurchaseOrderListWarehouseLabel,
} from '../../utils/purchase-order-display.util';
import { FilterBarComponent } from '../../components/filter-bar/filter-bar.component';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { IDatatableConfig, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { OrderDetailDialogComponent } from '../../components/order-detail-dialog/order-detail-dialog.component';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { CreatePurchaseOrderModalComponent } from '../../components/create-purchase-order-modal/create-purchase-order-modal.component';
import { OversellOrdersDialogComponent } from '../../components/oversell-orders-dialog/oversell-orders-dialog.component';
import { OversellOrdersService } from '../../services/oversell-orders.service';
import { SpecialOrdersDialogComponent } from '../../components/special-orders-dialog/special-orders-dialog.component';
import { PurchaseOrderExportDialogComponent } from '../../components/purchase-order-export-dialog/purchase-order-export-dialog.component';
import { TaxCalculatorService } from '../../services/tax-calculator.service';
import { formatApiDate } from '../../../../core/utils/api-datetime.util';
import { AuthService } from '../../../../core/services/auth.service';
import { SUBMODULES } from '../../../../core/config/submodules';
import { PURCHASE_ORDER_PERMISSIONS } from '../../config/permissions.config';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { Download, LucideAngularModule, Plus } from 'lucide-angular';

/** Celdas de la tira de stats que filtran el listado (`null` = todas). */
type PurchaseStatKey = 'created' | 'received' | 'paid' | 'debt';

@Component({
  selector: 'app-purchase-order-list',
  standalone: true,
  imports: [
    CommonModule,
    FilterBarComponent,
    DatatableWrapperComponent,
    EmptyStageComponent,
    LucideAngularModule,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
  ],
  templateUrl: './purchase-order-list.component.html',
  styleUrls: ['./purchase-order-list.component.scss']
})
export class PurchaseOrderListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;
  private readonly filterBar = viewChild(FilterBarComponent);

  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly Math = Math;
  readonly Download = Download;
  readonly Plus = Plus;
  readonly cardSkeletonSlots = [1, 2, 3, 4];

  /** Columnas opcionales; se ocultan en este orden cuando la tabla no cabe y su dato pasa a otra celda. */
  private static readonly COLLAPSE_ORDER = ['warehouse', 'razon_social', 'payment_status', 'created_at'];

  private static readonly ALL_COLUMNS = [
    { name: 'Folio', prop: 'folio', sortable: true, canAutoResize: true, width: 115 },
    { name: 'Proveedor', prop: 'vendor', sortable: true, canAutoResize: true, width: 190 },
    { name: 'Razón social', prop: 'razon_social', sortable: false, canAutoResize: true, width: 160 },
    { name: 'Sucursal', prop: 'sucursal', sortable: false, canAutoResize: true, width: 120 },
    { name: 'Almacén', prop: 'warehouse', sortable: false, canAutoResize: true, width: 130 },
    { name: 'Estado', prop: 'status', sortable: true, canAutoResize: true, width: 110 },
    { name: 'Total', prop: 'payable_total', sortable: true, canAutoResize: true, width: 150 },
    { name: 'Pago', prop: 'payment_status', sortable: false, canAutoResize: true, width: 105 },
    { name: 'Fecha', prop: 'created_at', sortable: true, canAutoResize: true, width: 120 },
  ];

  /** Las celdas salen más anchas que el ancho configurado (padding, etiquetas). */
  private static readonly RENDER_SLACK = 1.14;

  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  // State signals
  private ordersData = signal<PurchaseOrder[]>([]);
  private filtersState = signal<OrderFilters>({});
  private paginationState = signal<PaginationParams>({ page: 1, limit: 15 });
  private loadingState = signal<boolean>(true);
  private totalResultsState = signal<number>(0);
  private hasMoreState = signal<boolean>(true);
  private statsState = signal<PurchaseOrderListStats>(emptyPurchaseOrderListStats());
  statsReady = signal(false);
  statsError = signal(false);
  private loadGeneration = 0;
  
  // Table configuration
  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: PurchaseOrderListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: true,
    page: 1,
    limit: 15,
    totalResults: 0,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron órdenes de compra' },
    columnMode: 'force',
    reorderable: false,
    loading: true,
  });
  
  // Public readonly signals
  orders = this.ordersData.asReadonly();
  filters = this.filtersState.asReadonly();
  loading = this.loadingState.asReadonly();
  hasMore = this.hasMoreState.asReadonly();

  /** Cards leen stats del GET (todos los filtros), no la página. */
  totalOrders = computed(() => this.statsState().count || this.totalResultsState());

  creadasCount = computed(() => this.statusCount('Creada'));
  recibidasCount = computed(() => this.statusCount('Recibida'));
  pagadasCount = computed(() => this.paymentCount('Pagado'));
  pendientesCount = computed(() => this.paymentCount('Pendiente'));

  hasAnyDebt = computed(() =>
    this.paymentAmount('Pendiente', 'MXN') > 0 || this.paymentAmount('Pendiente', 'USD') > 0
  );

  /** Tira de stats: sale del mismo GET del listado (`response.stats`), sin llamadas extra. */
  readonly statItems = computed((): StatStripItem[] => {
    const debt = this.hasAnyDebt();
    return [
      this.statItem(null, 'Órdenes', this.totalOrders(), this.currencyAmount('MXN'), this.currencyAmount('USD'), 'Todas las órdenes del filtro'),
      this.statItem('created', 'Creadas', this.creadasCount(), this.statusAmount('Creada', 'MXN'), this.statusAmount('Creada', 'USD'), 'Órdenes en estado Creada'),
      this.statItem('received', 'Recibidas', this.recibidasCount(), this.statusAmount('Recibida', 'MXN'), this.statusAmount('Recibida', 'USD'), 'Órdenes en estado Recibida'),
      this.statItem('paid', 'Pagadas', this.pagadasCount(), this.paymentAmount('Pagado', 'MXN'), this.paymentAmount('Pagado', 'USD'), 'Órdenes con pago cubierto'),
      debt
        ? {
            ...this.statItem('debt', 'Deuda', this.pendientesCount(), this.paymentAmount('Pendiente', 'MXN'), this.paymentAmount('Pendiente', 'USD'), 'Órdenes con pago pendiente'),
            tone: 'late' as const,
          }
        : { key: 'debt', label: 'Deuda', count: this.pendientesCount(), meta: 'Sin deuda', tone: 'good' as const, hint: 'Sin órdenes con pago pendiente' },
    ];
  });

  /** Celda activa de la tira según los filtros de estado / pago. */
  readonly activeStatKey = computed((): PurchaseStatKey | null => {
    const filters = this.filtersState();
    const payment = (filters.paymentStatus ?? '').toString();
    if (filters.status && !payment && !filters.unpaid) {
      if (filters.status === 'Creada') return 'created';
      if (filters.status === 'Recibida') return 'received';
      return null;
    }
    if (!filters.status) {
      if (filters.unpaid || payment === 'Pendiente') return 'debt';
      if (payment === 'Pagado') return 'paid';
    }
    return null;
  });

  /** Chips de filtros activos (etiquetas de los catálogos del filter-bar). */
  readonly activeChips = computed((): FilterChip[] => {
    const filters = this.filtersState();
    const bar = this.filterBar();
    bar?.catalogVersion();
    const chips: FilterChip[] = [];
    if (filters.search) chips.push({ key: 'search', label: `"${filters.search}"` });
    if (filters.fiscal_configuration_id) {
      chips.push({ key: 'fiscal_configuration_id', label: bar?.fiscalLabelById(filters.fiscal_configuration_id) ?? 'Razón social' });
    }
    if (filters.billing_branch_id) {
      chips.push({ key: 'billing_branch_id', label: bar?.branchLabelById(filters.billing_branch_id) ?? 'Sucursal' });
    }
    if (filters.vendorId) {
      chips.push({ key: 'vendorId', label: bar?.vendorLabelById(filters.vendorId) ?? 'Proveedor' });
    }
    if (filters.warehouseId) {
      chips.push({ key: 'warehouseId', label: bar?.warehouseLabelById(filters.warehouseId) ?? 'Almacén' });
    }
    if (filters.status) chips.push({ key: 'status', label: `Estado: ${filters.status}` });
    if (filters.unpaid) {
      chips.push({ key: 'unpaid', label: 'Por pagar' });
    } else if (filters.paymentStatus) {
      chips.push({ key: 'paymentStatus', label: `Pago: ${filters.paymentStatus}` });
    }
    if (filters.dateFrom || filters.dateTo) {
      const preset = bar?.dateRangeLabel();
      const range = [filters.dateFrom, filters.dateTo].filter(Boolean).join(' – ');
      chips.push({ key: 'date', label: `Fecha: ${preset || range}` });
    }
    return chips;
  });

  /** Filtros que solo vienen de la URL (sin control propio en el filter-bar). */
  readonly hasUrlOnlyFilters = computed(() => {
    const filters = this.filtersState();
    return Boolean(filters.unpaid || filters.vendorId || filters.paymentStatus);
  });

  readonly canViewStats = signal(false);

  readonly initialFiscalConfigurationId: string;
  readonly initialBillingBranchId: string;

  constructor(
    private purchaseOrderService: PurchaseOrderService,
    private route: ActivatedRoute,
    private router: Router,
    private dialog: MatDialog,
    private taxCalculator: TaxCalculatorService,
    private authService: AuthService,
  ) {
    this.canViewStats.set(this.authService.hasPermission(PURCHASE_ORDER_PERMISSIONS.viewStats));
    this.canSpecialOrders.set(this.authService.hasFeature(SUBMODULES.specialOrders));
    this.canOversell.set(this.authService.hasFeature(SUBMODULES.oversell));
    if (this.canOversell()) this.oversell.refreshCount();
    this.initialFiscalConfigurationId = this.authService.getDefaultListFiscalConfigurationId() ?? '';
    this.initialBillingBranchId = this.authService.getDefaultListBillingBranchId() ?? '';
    this.filtersState.set({
      ...(this.initialFiscalConfigurationId
        ? { fiscal_configuration_id: this.initialFiscalConfigurationId }
        : {}),
      ...(this.initialBillingBranchId ? { billing_branch_id: this.initialBillingBranchId } : {}),
    });
  }

  /** VEN-01: productos Sobre pedido en cotizaciones vigentes. */
  /** Submódulo Sobre pedido prendido para la organización. */
  readonly canSpecialOrders = signal(false);

  /** Sobreventa: órdenes vendidas sin existencia que Compras debe comprar. */
  readonly canOversell = signal(false);
  readonly oversell = inject(OversellOrdersService);

  openOversell(): void {
    if (this.dialog.openDialogs.some((ref) => ref.componentInstance instanceof OversellOrdersDialogComponent)) return;
    this.dialog.open(OversellOrdersDialogComponent, { width: '760px', maxWidth: '96vw', autoFocus: false });
  }

  openSpecialOrders(): void {
    if (this.dialog.openDialogs.some((ref) => ref.componentInstance instanceof SpecialOrdersDialogComponent)) return;
    this.dialog.open(SpecialOrdersDialogComponent, { width: '720px', maxWidth: '96vw', autoFocus: false });
  }

  ngOnInit(): void {
    let known = false;
    this.authService.permissions$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const allowed = this.authService.hasPermission(PURCHASE_ORDER_PERMISSIONS.viewStats);
        const changed = known && allowed !== this.canViewStats();
        known = true;
        this.canViewStats.set(allowed);
        if (!allowed) {
          this.statsState.set(emptyPurchaseOrderListStats());
        }
        if (changed) this.loadOrders();
      });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        // Aviso "Producto sobre pedido" → Ver: abre la lista.
        // Aviso de sobreventa -> Ver: abre los pedidos de sobreventa.
        if (params.get('tab') === 'oversell') {
          if (this.canOversell()) this.openOversell();
          this.router.navigate([], { relativeTo: this.route, queryParams: { tab: null }, queryParamsHandling: 'merge', replaceUrl: true });
          return;
        }
        if (params.get('tab') === 'special-orders') {
          if (this.canSpecialOrders()) this.openSpecialOrders();
          this.router.navigate([], { relativeTo: this.route, queryParams: { tab: null }, queryParamsHandling: 'merge', replaceUrl: true });
          return;
        }
        this.filtersState.update((prev) => this.mergeQueryParamsIntoFilters(prev, params));
        this.setPage(1);
        this.loadOrders();
      });
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.fitColumns(body.clientWidth));
    this.resizeObserver.observe(body);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  private fitColumns(available: number): void {
    if (!available) return;
    const columns = PurchaseOrderListComponent.ALL_COLUMNS;
    const hidden = new Set<string>();
    const widthOf = () => columns
      .filter((column) => !hidden.has(column.prop))
      .reduce((sum, column) => sum + column.width, 0) * PurchaseOrderListComponent.RENDER_SLACK;
    for (const prop of PurchaseOrderListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: columns.filter((column) => !hidden.has(column.prop)),
    }));
  }

  /** Clic en la tira de stats: filtra por estado o pago; repetir el clic lo quita. */
  onStatSelect(key: string | null): void {
    const next = (key === this.activeStatKey() ? null : key) as PurchaseStatKey | null;
    const bar = this.filterBar();
    if (!bar) return;
    this.clearUrlPaymentParams();
    switch (next) {
      case 'created':
        bar.setQuickFilter('Creada', '');
        break;
      case 'received':
        bar.setQuickFilter('Recibida', '');
        break;
      case 'paid':
        bar.setQuickFilter('', 'Pagado');
        break;
      case 'debt':
        bar.setQuickFilter('', 'Pendiente');
        break;
      default:
        bar.setQuickFilter('', '');
    }
  }

  /** "×" de un chip. Lo que viene de la URL también se quita de ahí. */
  removeChip(key: string): void {
    if (key === 'unpaid' || key === 'paymentStatus') this.clearUrlPaymentParams();
    if (key === 'vendorId' && this.route.snapshot.queryParamMap.get('vendor_id')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { vendor_id: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
    this.filterBar()?.clearKey(key);
  }

  /** "Limpiar todos": el filter-bar ya emitió filtros vacíos; aquí se limpia la URL. */
  onClearedAll(): void {
    const params = this.route.snapshot.queryParamMap;
    if (!['vendor_id', 'unpaid', 'payment_status'].some((name) => params.has(name))) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { vendor_id: null, unpaid: null, payment_status: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Quita `unpaid` / `payment_status` de la URL para que la tira o el chip manden. */
  private clearUrlPaymentParams(): void {
    const params = this.route.snapshot.queryParamMap;
    if (!params.has('unpaid') && !params.has('payment_status')) return;
    this.filtersState.update((prev) => {
      const next = { ...prev };
      delete next.unpaid;
      delete next.paymentStatus;
      return next;
    });
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { unpaid: null, payment_status: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private mergeQueryParamsIntoFilters(prev: OrderFilters, params: ParamMap): OrderFilters {
    const next: OrderFilters = { ...prev };
    // Sin parámetro en la URL, proveedor y pago vuelven a lo que tenga el filter-bar
    // (antes se borraban y se perdía, p. ej., el filtro de la tira al buscar).
    const bar = this.filterBar()?.currentFilters();

    const search = params.get('search')?.trim() || undefined;
    if (search) {
      next.search = search;
    } else {
      delete next.search;
    }

    const vendorId = params.get('vendor_id')?.trim() || undefined;
    if (vendorId) {
      next.vendorId = vendorId;
    } else if (bar?.vendorId) {
      next.vendorId = bar.vendorId;
    } else {
      delete next.vendorId;
    }

    const unpaidParam = params.get('unpaid')?.trim().toLowerCase();
    const unpaid = unpaidParam === '1' || unpaidParam === 'true';
    if (unpaid) {
      next.unpaid = true;
      delete next.paymentStatus;
    } else {
      delete next.unpaid;
      const paymentStatus = params.get('payment_status')?.trim() || undefined;
      if (paymentStatus) {
        next.paymentStatus = paymentStatus;
      } else if (bar?.paymentStatus) {
        next.paymentStatus = bar.paymentStatus;
      } else {
        delete next.paymentStatus;
      }
    }

    return next;
  }

  private queryScopedFilters(filters: OrderFilters): OrderFilters {
    const params = this.route.snapshot.queryParamMap;
    return this.mergeQueryParamsIntoFilters(filters, params);
  }

  /**
   * Load orders from API
   */
  loadOrders(): void {
    const requestId = ++this.loadGeneration;
    const requested = this.paginationState();
    this.loadingState.set(true);
    this.table_config.update(c => ({
      ...c,
      page: requested.page,
      limit: requested.limit,
      loading: true,
    }));
    
    this.purchaseOrderService
      .getOrders(this.filtersState(), requested)
      .subscribe({
        next: (response) => {
          if (requestId !== this.loadGeneration) {
            return;
          }
          let orders: PurchaseOrder[] = [];
          let total = 0;

          if (Array.isArray(response)) {
            orders = response as any;
            total = orders.length;
          } else if (response.data) {
            orders = response.data;
            total = response.total || response.data.length;
          } else {
            console.error('Unknown response format:', response);
          }

          const hasNext = requested.page * requested.limit < total;
          this.ordersData.set(orders);
          this.totalResultsState.set(total);
          this.hasMoreState.set(hasNext);
          this.statsState.set(
            this.canViewStats()
              ? normalizePurchaseOrderListStats(
                  Array.isArray(response) ? undefined : response.stats,
                  total,
                )
              : emptyPurchaseOrderListStats(),
          );
          this.statsReady.set(true);
          this.statsError.set(false);
          
          this.table_config.update(c => ({
            ...c,
            rows: orders,
            page: requested.page,
            limit: requested.limit,
            totalResults: total,
            hasNext: hasNext,
            loading: false,
          }));
          
          this.loadingState.set(false);
        },
        error: (error) => {
          if (requestId !== this.loadGeneration) {
            return;
          }
          console.error('Error loading orders:', error);
          if (!this.statsReady()) this.statsError.set(true);
          this.loadingState.set(false);
          this.table_config.update(c => ({ ...c, loading: false }));
        }
      });
  }

  /**
   * Apply filters
   */
  applyFilters(filters: OrderFilters): void {
    this.filtersState.set({
      ...this.queryScopedFilters(filters),
      ...filters,
    });
    this.setPage(1);
    const currentSearch = this.route.snapshot.queryParamMap.get('search')?.trim() || undefined;
    const nextSearch = filters.search?.trim() || undefined;

    if (currentSearch !== nextSearch) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { search: nextSearch ?? null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
      return;
    }

    this.loadOrders();
  }

  /**
   * Handle pagination change
   */
  onPageChange(event: IPaginationEvent): void {
    const page = Math.max(1, Number(event.page) || 1);
    const limit = Math.max(1, Number(event.limit) || this.paginationState().limit || 15);
    this.setPage(page, limit);
    this.loadOrders();
  }

  private setPage(page: number, limit = this.paginationState().limit || 15): void {
    this.paginationState.set({ page, limit });
    this.table_config.update((config) => ({ ...config, page, limit }));
  }

  /**
   * Handle sort change
   */
  onSortChange(event: ISortEvent): void {
    console.log('Sort changed:', event);
  }

  /** Tono de `.lp-status` para el estado de la orden. */
  statusTone(status: OrderStatus | string | undefined): string {
    switch (status) {
      case 'Creada':
        return 'info';
      case 'Recibida':
        return 'good';
      case 'Cancelada':
        return 'bad';
      case 'En Proceso':
        return 'warn';
      default:
        return 'neutral';
    }
  }

  getFiscalLabel(order: PurchaseOrder): string {
    return getPurchaseOrderListFiscalLabel(order);
  }

  getBranchLabel(order: PurchaseOrder): string {
    return getPurchaseOrderListBranchLabel(order);
  }

  getWarehouseLabel(order: PurchaseOrder): string {
    return getPurchaseOrderListWarehouseLabel(order);
  }

  /** Tono de `.lp-status` para el estado de pago. */
  paymentTone(paymentStatus: PaymentStatus | string | undefined): string {
    if (this.isPaymentPaid(paymentStatus)) return 'good';
    switch (paymentStatus) {
      case 'Parcial':
        return 'warn';
      case 'Pendiente':
        return 'bad';
      default:
        return 'neutral';
    }
  }

  private isPaymentPaid(paymentStatus: PaymentStatus | string | undefined): boolean {
    const normalized = (paymentStatus ?? '').toString().toLowerCase();
    return normalized === 'pagada' || normalized === 'pagado';
  }

  currencyAmount(currency: PaymentCurrency): number {
    return this.statNumber(this.statsState().by_currency[currency].amount);
  }

  statusAmount(status: 'Creada' | 'Recibida', currency: PaymentCurrency): number {
    return this.statNumber(this.statsState().by_currency[currency].by_status[status].amount);
  }

  paymentAmount(status: 'Pagado' | 'Pendiente', currency: PaymentCurrency): number {
    return this.statNumber(this.statsState().by_currency[currency].by_payment[status].amount);
  }

  /**
   * Una celda de la tira: monto en pesos y, si hay, dólares como nota. No se suman.
   * El detalle completo (MXN y USD) va en el tooltip.
   */
  private statItem(
    key: PurchaseStatKey | null,
    label: string,
    count: number,
    mxn: number,
    usd: number,
    hint: string,
  ): StatStripItem {
    const mxnText = this.formatStatsAmount(mxn, 'MXN');
    const usdText = this.formatStatsAmount(usd, 'USD');
    return {
      key,
      label,
      count,
      amount: mxnText,
      meta: usd > 0 ? `+ ${usdText}` : null,
      hint: `${hint} · ${mxnText} · ${usdText}`,
    };
  }

  /** Formato de cards: `MXN $1,045,914.40`. Nunca un $ genérico mezclado. */
  formatStatsAmount(amount: number, currency: PaymentCurrency): string {
    const body = new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(this.statNumber(amount));
    return `${currency} $${body}`;
  }

  /**
   * Format currency amount
   */
  formatCurrency(amount: number, currency: 'MXN' | 'USD' = 'MXN'): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount ?? 0);
  }

  getOrderCurrency(order: PurchaseOrder): 'MXN' | 'USD' {
    return order.payments_summary?.currency ?? order.payment_currency ?? 'MXN';
  }

  /**
   * Format date to human readable format (e.g., "Marzo 20 3:33 PM")
   */
  formatDateHuman(date: string | Date): string {
    if (!date) return '';
    const formatted = formatApiDate(date, 'human');
    // Formato estándar `Ago 3 26`: año a 2 dígitos.
    return formatted === '—' ? '' : formatted.replace(/(\d{2})(\d{2})$/, '$2');
  }

  /**
   * Get total amount from order
   */
  vendorName(order: PurchaseOrder): string {
    return order.vendor?.company_name || order.vendor?.name || 'Sin proveedor';
  }

  getOrderTotal(order: PurchaseOrder): number {
    const payable = order.payable_total;
    if (payable != null && payable !== '') {
      const amount = typeof payable === 'number' ? payable : parseFloat(String(payable));
      if (Number.isFinite(amount)) return amount;
    }
    return parseFloat(order.requested_total || '0') || 0;
  }

  /**
   * Navigate to order detail
   */
  navigateToDetail(order: PurchaseOrder): void {
    this.dialog
      .open(OrderDetailDialogComponent, {
        ...ORDER_DETAIL_DIALOG_OPTIONS,
        data: { orderId: order.id },
      })
      .afterClosed()
      .subscribe(() => {
        this.loadOrders();
      });
  }

  /**
   * Navigate to create order
   */
  navigateToCreate(): void {
    this.dialog.open(CreatePurchaseOrderModalComponent, {
      width: '1100px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'create-purchase-order-modal'
    }).afterClosed().subscribe(result => {
      if (result) {
        this.loadOrders();
      }
    });
  }

  openExportModal(): void {
    this.dialog.open(PurchaseOrderExportDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      autoFocus: false,
      data: { filters: { ...this.filtersState() } },
    });
  }

  /**
   * Load more orders (infinite scroll)
   */
  loadMore(): void {
    if (!this.hasMoreState() || this.loadingState()) {
      return;
    }
    
    const currentPagination = this.paginationState();
    this.setPage(currentPagination.page + 1, currentPagination.limit);
    this.loadOrders();
  }

  private statusCount(status: 'Creada' | 'Recibida'): number {
    const stats = this.statsState().by_currency;
    return this.statNumber(stats.MXN.by_status[status].count)
      + this.statNumber(stats.USD.by_status[status].count);
  }

  private paymentCount(status: 'Pagado' | 'Pendiente'): number {
    const stats = this.statsState().by_currency;
    return this.statNumber(stats.MXN.by_payment[status].count)
      + this.statNumber(stats.USD.by_payment[status].count);
  }

  private statNumber(value: number | string | undefined | null): number {
    return Number(value) || 0;
  }
}
