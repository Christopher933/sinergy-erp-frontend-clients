import { SalesTabsComponent } from '../../components/sales-tabs/sales-tabs.component';
import { OrderTicketButtonComponent } from '../../../../core/components/order-ticket-button/order-ticket-button.component';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { SalesOrderService } from '../../services/sales-order.service';
import {
  emptySalesOrderListStats,
  normalizeSalesOrderListStats,
  SalesOrder,
  SalesOrderCollectionChannel,
  SalesOrderFilters,
  SalesOrderInvoiceShortcut,
  SalesOrderListStats,
  SalesOrderSaleScope,
  SalesOrderStatus,
  SalesOrderTrend,
  SalesPaymentStatus,
  PaginationParams,
} from '../../models/sales-order.model';
import { SalesOrderTrendComponent } from '../../components/sales-order-trend/sales-order-trend.component';
import { CreateSalesOrderModalComponent } from '../../components/create-sales-order-modal/create-sales-order-modal.component';
import { WaitingBackorder } from '../../models/sales-order.model';
import { BackorderNoticeService } from '../../services/backorder-notice.service';
import { SalesOrderDetailDialogComponent } from '../../components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import {
  SalesOrderExportDialogComponent,
  SalesOrderExportDialogResult,
} from '../../components/sales-order-export-dialog/sales-order-export-dialog.component';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { IColumn, IDatatableConfig, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { TaxCalculatorService } from '../../../purchase-orders/services/tax-calculator.service';
import { ToastService } from '../../../../core/services/toast.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Branch } from '../../../settings/models/branch.model';
import { formatApiDate } from '../../../../core/utils/api-datetime.util';
import {
  getSalesOrderListBranchLabel,
  getSalesOrderListCompanyName,
  getSalesOrderListCustomerName,
  getSalesOrderListFiscalLabel,
  getSalesOrderStatus,
  getSalesOrderTotal,
} from '../../utils/sales-order-display.util';
import { salesOrderListPaymentMetaLabel } from '../../utils/sales-order-collection.util';
import { getInvoiceStatusLabel } from '../../utils/cfdi-xml-builder.util';
import { AuthService } from '../../../../core/services/auth.service';
import { SALES_ORDER_PERMISSIONS } from '../../config/permissions.config';
import { ChartLine, ChevronRight, Download, LucideAngularModule, Plus, RefreshCw, SlidersHorizontal, X } from 'lucide-angular';

type LpTone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';
type StatKey = 'open' | 'delivered' | 'paid' | 'pending' | 'cancelled' | 'delivered_unpaid';
type DateRange = '' | 'today' | 'week' | 'month' | 'range';

/** Cliente que llega por URL (`customer_id` + `customer`); ya no hay campo, solo su chip. */
interface CustomerFilterOption {
  id: string;
  label: string;
}

/** Filtros que viven en la barra (en pantallas táctiles también van al modal). */
const OUTER_FILTER_KEYS = ['status', 'payment', 'date', 'credit'];

/** Filtros que viven en la página (la URL solo guarda búsqueda, cliente, razón social y sucursal). */
interface ListFilterState {
  search: string;
  customer: CustomerFilterOption | null;
  fiscalId: string;
  branchId: string;
  status: string;
  payment: string;
  scope: string;
  channel: string;
  credit: boolean;
  dateRange: DateRange;
  dateFrom: string;
  dateTo: string;
}

const EMPTY_FILTERS: ListFilterState = {
  search: '',
  customer: null,
  fiscalId: '',
  branchId: '',
  status: '',
  payment: '',
  scope: '',
  channel: '',
  credit: false,
  dateRange: '',
  dateFrom: '',
  dateTo: '',
};

@Component({
  selector: 'app-sales-order-list',
  standalone: true,
  imports: [OrderTicketButtonComponent, 
    CommonModule,
    DatatableWrapperComponent,
    EmptyStageComponent,
    SalesOrderTrendComponent,
    SearchComponent,
    PageHeaderComponent,
    SalesTabsComponent,
    StatStripComponent,
    FilterChipsComponent,
    LucideAngularModule,
  ],
  templateUrl: './sales-order-list.component.html',
  styleUrls: ['./sales-order-list.component.scss'],
})
export class SalesOrderListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;
  @ViewChild(SearchComponent) private searchBox?: SearchComponent;

  /** Columnas opcionales; se ocultan en este orden cuando la tabla no cabe. */
  private static readonly COLLAPSE_ORDER = ['sale_scope', 'created_at', 'billing_branch', 'invoice'];

  private static readonly ALL_COLUMNS: IColumn[] = [
    { name: 'Folio', prop: 'folio', sortable: true, canAutoResize: true, width: 120 },
    { name: 'Tipo', prop: 'sale_scope', sortable: false, canAutoResize: true, width: 100 },
    { name: 'Cliente', prop: 'customer', sortable: true, canAutoResize: true, width: 200 },
    { name: 'Sucursal', prop: 'billing_branch', sortable: false, canAutoResize: true, width: 160 },
    { name: 'Estado', prop: 'status', sortable: true, canAutoResize: true, width: 125 },
    { name: 'Total', prop: 'requested_total', sortable: true, canAutoResize: true, width: 115 },
    { name: 'Pago', prop: 'payment_status', sortable: false, canAutoResize: true, width: 160 },
    { name: 'Factura', prop: 'invoice', sortable: false, canAutoResize: true, width: 130 },
    { name: 'Fecha', prop: 'created_at', sortable: true, canAutoResize: true, width: 100 },
    { name: '', prop: 'go', sortable: false, canAutoResize: false, width: 32 },
  ];

  /** Las celdas renderizadas salen más anchas que el ancho configurado (padding, textos). */
  private static readonly RENDER_SLACK = 1.14;

  private readonly destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly fiscalConfigurationService = inject(FiscalConfigurationService);
  private readonly branchService = inject(BranchService);
  private resizeObserver?: ResizeObserver;
  private bodyWidth = 0;

  readonly canViewStats = signal(this.authService.hasPermission(SALES_ORDER_PERMISSIONS.viewStats));

  readonly Math = Math;
  readonly ChevronRight = ChevronRight;
  readonly DownloadIcon = Download;
  readonly PlusIcon = Plus;
  readonly RefreshIcon = RefreshCw;
  readonly TrendIcon = ChartLine;
  readonly FiltersIcon = SlidersHorizontal;
  readonly CloseIcon = X;
  readonly cardSkeletonSlots = [1, 2, 3, 4];

  readonly statusOptions: { label: string; value: string }[] = [
    { label: 'Creada', value: 'Creada' },
    { label: 'Reservada', value: 'Reservada' },
    // En selección = en Mesa de Control.
    { label: 'En selección', value: 'En Selección' },
    { label: 'Lista para envío', value: 'Lista para envío' },
    { label: 'En camino', value: 'En Camino,En camión' },
    { label: 'Surtida', value: 'Surtida' },
    { label: 'Entregada', value: 'Entregada,Entregada parcial' },
    { label: 'Cancelada', value: 'Cancelada' },
  ];

  readonly saleScopeOptions: { label: string; value: SalesOrderSaleScope }[] = [
    { label: 'Inventario', value: 'inventory' },
    { label: 'Servicios', value: 'services' },
    { label: 'Productos y servicios', value: 'combined' },
  ];

  readonly paymentStatusOptions: { label: string; value: SalesPaymentStatus }[] = [
    { label: 'Pendiente', value: 'Pendiente' },
    { label: 'Pagado', value: 'Pagado' },
  ];

  readonly collectionChannelOptions: { label: string; value: SalesOrderCollectionChannel }[] = [
    { label: 'POS Caja', value: 'pos_cobranza' },
    { label: 'Cobrada manual', value: 'manual' },
    { label: 'POS Caja + Manual', value: 'mixed' },
  ];

  readonly dateRangeOptions: { label: string; value: DateRange }[] = [
    { label: 'Hoy', value: 'today' },
    { label: 'Esta semana', value: 'week' },
    { label: 'Este mes', value: 'month' },
    { label: 'Rango', value: 'range' },
  ];

  private ordersData = signal<SalesOrder[]>([]);
  private filtersState = signal<SalesOrderFilters>({});
  private paginationState = signal<PaginationParams>({ page: 1, limit: 15 });
  private loadingState = signal<boolean>(true);
  private totalResultsState = signal<number>(0);
  private hasMoreState = signal<boolean>(true);
  private loadSeq = 0;
  private trendSeq = 0;

  /** Filtros visibles en la barra. */
  readonly filters = signal<ListFilterState>({ ...EMPTY_FILTERS });
  readonly fiscalConfigurations = signal<FiscalConfiguration[]>([]);
  readonly branches = signal<Branch[]>([]);

  /** Modal "Filtros" (escritorio y táctil). */
  readonly filtersOpen = signal(false);
  /** < 1024px: Estado, Pago, Fecha y crédito también se mueven al modal. */
  readonly isTouch = signal(typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches);
  private touchQuery?: MediaQueryList;
  private readonly onTouchChange = (event: MediaQueryListEvent) => this.isTouch.set(event.matches);

  /** Gráfica de 12 meses: se abre desde el header y solo entonces se carga. */
  readonly trendOpen = signal(false);
  trend = signal<SalesOrderTrend | null>(null);
  trendLoading = signal(false);
  trendError = signal(false);
  invoicePop = signal<{ top: number; left: number; invoice: SalesOrderInvoiceShortcut } | null>(null);

  /** Columnas que no caben y cuyo dato pasa debajo de otra celda. */
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: SalesOrderListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: true,
    page: 1,
    limit: 15,
    pageSizeOptions: [15, 30, 50, 100],
    totalResults: 0,
    loading: true,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron órdenes de venta' },
    columnMode: 'force',
    reorderable: false,
  });

  orders = this.ordersData.asReadonly();
  loading = this.loadingState.asReadonly();
  hasMore = this.hasMoreState.asReadonly();

  private statsState = signal<SalesOrderListStats>(emptySalesOrderListStats());
  statsReady = signal(false);
  statsError = signal(false);

  /** Stats del GET (todo el filtro), no de la página. */
  totalOrders = computed(() => this.statsState().count);
  hasUsd = computed(() => this.statNumber(this.statsState().by_currency.USD.count) > 0);

  /** Celda activa de la tira según los filtros de estado/pago. */
  readonly activeStat = computed<string | null>(() => {
    const f = this.filters();
    if (f.payment === 'Pagado' && !f.status) return 'paid';
    if (f.payment === 'Pendiente' && !f.status) return 'pending';
    if (!f.status && !f.payment) return null;
    return '__custom__';
  });

  /**
   * Tira de stats: 4 preguntas que no se enciman.
   * Ventas (sin canceladas) · Por entregar · Por cobrar · Cobrado.
   * Montos en la moneda principal; el desglose MXN/USD va en el tooltip.
   */
  readonly statItems = computed((): StatStripItem[] => {
    if (!this.statsReady()) return [];
    const salesCount = Math.max(0, this.totalOrders() - this.bucketCount('cancelled'));
    const salesMxn = Math.max(0, this.currencyAmount('MXN') - this.bucketAmount('cancelled', 'MXN'));
    const salesUsd = Math.max(0, this.currencyAmount('USD') - this.bucketAmount('cancelled', 'USD'));
    const cancelled = this.bucketCount('cancelled');

    const openCount = this.bucketCount('open');
    const pendingCount = this.bucketCount('pending');
    const pendingMxn = this.bucketAmount('pending', 'MXN');
    const pendingUsd = this.bucketAmount('pending', 'USD');
    const unpaidDelivered = this.bucketCount('delivered_unpaid');

    const paidMxn = this.bucketAmount('paid', 'MXN');
    const paidUsd = this.bucketAmount('paid', 'USD');
    const onlyUsd = salesMxn <= 0 && salesUsd > 0;
    const paidPct = this.percent(onlyUsd ? paidUsd : paidMxn, onlyUsd ? salesUsd : salesMxn);
    const avgTicket = salesCount > 0 ? (onlyUsd ? salesUsd : salesMxn) / salesCount : 0;

    return [
      {
        key: null,
        label: 'Ventas',
        count: salesCount,
        amount: this.mainAmount(salesMxn, salesUsd),
        meta: salesCount > 0 ? `Ticket prom. ${this.formatCurrency(avgTicket)}` : 'Sin ventas',
        hint: this.hintFor(
          `Órdenes del filtro sin canceladas${cancelled ? ` (${cancelled} canceladas no cuentan)` : ''}.`,
          salesMxn,
          salesUsd,
        ),
      },
      {
        key: 'open',
        label: 'Por entregar',
        count: openCount,
        amount: openCount ? this.mainAmount(this.bucketAmount('open', 'MXN'), this.bucketAmount('open', 'USD')) : null,
        meta: openCount ? 'En proceso, sin surtir' : 'Todo entregado',
        hint: this.hintFor('Órdenes aún no surtidas.', this.bucketAmount('open', 'MXN'), this.bucketAmount('open', 'USD')),
        tone: openCount ? 'default' : 'good',
        clickable: false,
      },
      {
        key: 'pending',
        label: 'Por cobrar',
        count: pendingCount,
        amount: pendingCount ? this.mainAmount(pendingMxn, pendingUsd) : null,
        meta: unpaidDelivered
          ? `${unpaidDelivered} entregada${unpaidDelivered === 1 ? '' : 's'} sin cobrar`
          : (pendingCount ? 'Sin entregas pendientes de cobro' : 'Nada por cobrar'),
        hint: this.hintFor('Órdenes con pago pendiente.', pendingMxn, pendingUsd),
        tone: pendingCount ? 'late' : 'good',
      },
      {
        key: 'paid',
        label: 'Cobrado',
        count: this.bucketCount('paid'),
        amount: this.mainAmount(paidMxn, paidUsd),
        meta: salesCount > 0 ? `${paidPct}% de lo vendido` : null,
        hint: this.hintFor('Órdenes pagadas.', paidMxn, paidUsd),
        tone: 'good',
      },
    ];
  });

  private percent(part: number, whole: number): number {
    if (!(whole > 0)) return 0;
    return Math.min(100, Math.round((part / whole) * 100));
  }

  readonly activeChips = computed((): FilterChip[] => {
    const f = this.filters();
    const chips: FilterChip[] = [];
    if (f.search.trim()) chips.push({ key: 'search', label: `Búsqueda: ${f.search.trim()}` });
    if (f.customer) chips.push({ key: 'customer', label: `Cliente: ${f.customer.label}` });
    if (f.fiscalId) {
      const fc = this.fiscalConfigurations().find((item) => item.id === f.fiscalId);
      chips.push({ key: 'fiscal', label: `Razón social: ${fc ? this.fiscalShortLabel(fc) : '…'}` });
    }
    if (f.branchId) {
      const branch = this.branches().find((item) => item.id === f.branchId);
      chips.push({ key: 'branch', label: `Sucursal: ${branch ? this.branchOptionLabel(branch) : '…'}` });
    }
    if (f.status) chips.push({ key: 'status', label: `Estado: ${this.optionLabel(this.statusOptions, f.status)}` });
    if (f.payment) chips.push({ key: 'payment', label: `Pago: ${f.payment}` });
    if (f.scope) chips.push({ key: 'scope', label: `Tipo: ${this.optionLabel(this.saleScopeOptions, f.scope)}` });
    if (f.channel) chips.push({ key: 'channel', label: `Cobro: ${this.optionLabel(this.collectionChannelOptions, f.channel)}` });
    if (f.credit) chips.push({ key: 'credit', label: 'Solo crédito' });
    if (f.dateRange || f.dateFrom || f.dateTo) chips.push({ key: 'date', label: `Fecha: ${this.dateChipLabel(f)}` });
    return chips;
  });

  /** Badge del botón "Filtros": filtros activos que están dentro del modal. */
  readonly modalFilterCount = computed(() => {
    const touch = this.isTouch();
    return this.activeChips().filter(
      (chip) => chip.key !== 'search' && chip.key !== 'customer' && (touch || !OUTER_FILTER_KEYS.includes(chip.key)),
    ).length;
  });

  readonly showBranchColumn = computed(() => !this.filtersState().billing_branch_id?.trim());

  readonly initialSearch: string;

  constructor(
    private salesOrderService: SalesOrderService,
    private dialog: MatDialog,
    private taxCalculator: TaxCalculatorService,
    private toast: ToastService,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    const params = this.route.snapshot.queryParamMap;
    this.initialSearch = params.get('search')?.trim() || '';
    const customerId = params.get('customer_id')?.trim() || '';
    const customerLabel = params.get('customer')?.trim() || '';
    const queryFiscal = params.get('fiscal_configuration_id')?.trim() || '';
    const queryBranch = params.get('billing_branch_id')?.trim() || '';
    const defaultFiscal = this.authService.getDefaultListFiscalConfigurationId() || '';
    const defaultBranch = this.authService.getDefaultListBillingBranchId() || '';
    const fiscalId = queryFiscal || defaultFiscal;
    const fiscalIsDefault = !queryFiscal || queryFiscal === defaultFiscal;
    const branchId = queryBranch || (fiscalIsDefault ? defaultBranch : '');
    const customer = customerId ? { id: customerId, label: customerLabel || customerId } : null;

    this.filters.set({ ...EMPTY_FILTERS, search: this.initialSearch, customer, fiscalId, branchId });
    this.filtersState.set(this.toApiFilters(this.filters()));
  }

  /** Órdenes por faltante (verificación) que esperan inventario: aviso arriba de la lista. */
  readonly waitingBackorders = signal<WaitingBackorder[]>([]);
  readonly backordersOpen = signal(false);
  readonly waitingWithoutDate = computed(() => this.waitingBackorders().filter((item) => item.delivery_date_pending).length);
  private readonly backorderNotice = inject(BackorderNoticeService);

  loadWaitingBackorders(): void {
    this.salesOrderService.getWaitingBackorders().subscribe({
      next: (result) => {
        this.waitingBackorders.set(result.items);
        this.backorderNotice.pendingDate.set(result.pending_date);
        // Con órdenes sin fecha, el aviso sale abierto para que Ventas las vea.
        if (result.pending_date) this.backordersOpen.set(true);
      },
      error: () => this.waitingBackorders.set([]),
    });
  }

  openOrderById(id: string): void {
    this.navigateToDetail({ id } as SalesOrder);
  }

  ngOnInit(): void {
    this.fitColumns();
    this.loadOrders();
    this.loadWaitingBackorders();
    // Aviso de faltante (menú / notificación): `?open=<id>` abre esa orden.
    const openId = this.route.snapshot.queryParamMap.get('open');
    if (openId) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true });
      this.openOrderById(openId);
    }
    this.loadFiscalConfigurations();
    this.loadBranchOptions(this.filters().fiscalId);

    if (typeof window !== 'undefined') {
      this.touchQuery = window.matchMedia('(max-width: 1023px)');
      this.touchQuery.addEventListener('change', this.onTouchChange);
    }

    let known = false;
    this.authService.permissions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const allowed = this.authService.hasPermission(SALES_ORDER_PERMISSIONS.viewStats);
      const changed = known && allowed !== this.canViewStats();
      known = true;
      this.canViewStats.set(allowed);
      if (!allowed) {
        this.trendOpen.set(false);
        this.trend.set(null);
        this.trendLoading.set(false);
        this.trendError.set(false);
        return;
      }
      if (changed) this.loadOrders();
    });
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => {
      this.bodyWidth = body.clientWidth;
      this.fitColumns();
    });
    this.resizeObserver.observe(body);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.touchQuery?.removeEventListener('change', this.onTouchChange);
  }

  openFilters(): void {
    this.filtersOpen.set(true);
  }

  @HostListener('document:keydown.escape')
  closeFilters(): void {
    this.filtersOpen.set(false);
  }

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  /** Oculta columnas opcionales (COLLAPSE_ORDER) hasta que la tabla quepa: nunca scroll horizontal. */
  private fitColumns(): void {
    const available = this.bodyWidth;
    const base = SalesOrderListComponent.ALL_COLUMNS.filter(
      (column) => column.prop !== 'billing_branch' || this.showBranchColumn(),
    );
    const hidden = new Set<string>();
    if (available) {
      const widthOf = () =>
        base
          .filter((column) => !hidden.has(String(column.prop)))
          .reduce((sum, column) => sum + (column.width || 0), 0) * SalesOrderListComponent.RENDER_SLACK;
      for (const prop of SalesOrderListComponent.COLLAPSE_ORDER) {
        if (widthOf() <= available - 24) break;
        hidden.add(prop);
      }
    }
    const columns = base.filter((column) => !hidden.has(String(column.prop)));
    const current = this.hiddenColumns();
    const sameHidden = hidden.size === current.size && [...hidden].every((prop) => current.has(prop));
    const sameColumns = columns.length === (this.table_config().columns?.length ?? 0);
    if (sameHidden && sameColumns) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({ ...config, columns }));
  }

  // ---------- Datos ----------------------------------------------------------

  loadOrders(): void {
    const seq = ++this.loadSeq;
    const requested = this.paginationState();
    this.loadingState.set(true);
    this.table_config.update(c => ({
      ...c,
      loading: true,
      page: requested.page,
      limit: requested.limit,
    }));

    this.salesOrderService.getOrders(this.filtersState(), requested).subscribe({
      next: (response) => {
        if (seq !== this.loadSeq) return;
        const orders = Array.isArray(response.data) ? response.data : [];
        const limit = Number(response.limit) || requested.limit;
        const total = Number(response.total) || 0;
        const page = Number(response.page) || requested.page;
        const totalPages = Number(response.totalPages) || Math.ceil(total / Math.max(limit, 1));
        const hasNext = page < totalPages;

        this.ordersData.set(orders);
        this.totalResultsState.set(total);
        this.hasMoreState.set(hasNext);

        this.table_config.update(c => ({
          ...c,
          rows: orders,
          totalResults: total,
          page,
          limit,
          hasNext,
          loading: false,
        }));

        if (response.stats) {
          this.statsState.set(normalizeSalesOrderListStats(response.stats, total));
          this.statsReady.set(true);
          this.statsError.set(false);
        } else if (!this.statsReady() && this.canViewStats()) {
          this.statsError.set(true);
        }
        this.loadingState.set(false);
      },
      error: (error) => {
        if (seq !== this.loadSeq) return;
        console.error('Error loading sales orders:', error);
        if (!this.statsReady()) this.statsError.set(true);
        this.loadingState.set(false);
        this.table_config.update(c => ({ ...c, loading: false }));
      }
    });
  }

  refresh(): void {
    if (this.loading()) return;
    this.loadOrders();
    if (this.trendOpen()) this.loadTrend();
  }

  toggleTrend(): void {
    const next = !this.trendOpen();
    this.trendOpen.set(next);
    if (next && !this.trend() && !this.trendLoading()) this.loadTrend();
  }

  loadTrend(): void {
    if (!this.canViewStats()) {
      this.trend.set(null);
      this.trendLoading.set(false);
      this.trendError.set(false);
      return;
    }
    const seq = ++this.trendSeq;
    this.trendLoading.set(true);
    this.trendError.set(false);
    this.salesOrderService.getSalesTrend(this.filtersState()).subscribe({
      next: (trend) => {
        if (seq !== this.trendSeq) return;
        this.trend.set(trend);
        this.trendLoading.set(false);
      },
      error: () => {
        if (seq !== this.trendSeq) return;
        this.trend.set(null);
        this.trendError.set(true);
        this.trendLoading.set(false);
      },
    });
  }

  private loadFiscalConfigurations(): void {
    this.fiscalConfigurationService.listFiscalConfigurations({ status: 'active', limit: 100 }).subscribe({
      next: (res) => this.fiscalConfigurations.set(Array.isArray(res) ? res : (res?.data ?? [])),
      error: () => this.fiscalConfigurations.set([]),
    });
  }

  private loadBranchOptions(fiscalId: string): void {
    const request = fiscalId ? this.branchService.getBranches(fiscalId) : this.branchService.getAllBranches();
    request.subscribe({
      next: (branches) => this.setBranches(Array.isArray(branches) ? branches : []),
      error: () => this.setBranches([]),
    });
  }

  private setBranches(branches: Branch[]): void {
    this.branches.set(branches);
  }

  // ---------- Filtros --------------------------------------------------------

  onSearchChange(value: string): void {
    const search = (value || '').trim();
    if (search === this.filters().search.trim()) return;
    this.patchFilters({ search });
  }

  onFiscalChange(value: string): void {
    this.branches.set([]);
    this.loadBranchOptions(value);
    this.patchFilters({ fiscalId: value, branchId: '' });
  }

  onBranchChange(value: string): void {
    this.patchFilters({ branchId: value });
  }

  onStatusChange(value: string): void {
    this.patchFilters({ status: value });
  }

  onPaymentChange(value: string): void {
    this.patchFilters({ payment: value });
  }

  onScopeChange(value: string): void {
    this.patchFilters({ scope: value });
  }

  onChannelChange(value: string): void {
    this.patchFilters({ channel: value });
  }

  toggleCredit(): void {
    this.patchFilters({ credit: !this.filters().credit });
  }

  onDateRangeChange(value: string): void {
    const range = (value || '') as DateRange;
    if (range === 'range') {
      // Espera a que elijan fechas; no recarga todavía.
      this.filters.update((f) => ({ ...f, dateRange: 'range' }));
      return;
    }
    const today = new Date();
    let dateFrom = '';
    let dateTo = '';
    if (range === 'today') {
      dateFrom = this.fmt(today);
      dateTo = this.fmt(today);
    } else if (range === 'week') {
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - today.getDay());
      dateFrom = this.fmt(weekStart);
      dateTo = this.fmt(today);
    } else if (range === 'month') {
      dateFrom = this.fmt(new Date(today.getFullYear(), today.getMonth(), 1));
      dateTo = this.fmt(today);
    }
    this.patchFilters({ dateRange: range, dateFrom, dateTo });
  }

  onDateFromChange(value: string): void {
    this.patchFilters({ dateFrom: value || '' });
  }

  onDateToChange(value: string): void {
    this.patchFilters({ dateTo: value || '' });
  }

  /** Clic en la tira: Por cobrar / Cobrado filtran por pago; Ventas limpia. */
  applyStat(key: string | null): void {
    const active = this.activeStat();
    const target = key === active ? null : key;
    switch (target as StatKey | null) {
      case 'paid':
        this.patchFilters({ status: '', payment: 'Pagado' });
        break;
      case 'pending':
        this.patchFilters({ status: '', payment: 'Pendiente' });
        break;
      default:
        this.patchFilters({ status: '', payment: '' });
    }
  }

  removeChip(key: string): void {
    switch (key) {
      case 'search':
        this.patchFilters({ search: '' });
        this.searchBox?.clear();
        break;
      case 'customer':
        this.patchFilters({ customer: null });
        break;
      case 'fiscal':
        this.onFiscalChange('');
        break;
      case 'branch':
        this.patchFilters({ branchId: '' });
        break;
      case 'status':
        this.patchFilters({ status: '' });
        break;
      case 'payment':
        this.patchFilters({ payment: '' });
        break;
      case 'scope':
        this.patchFilters({ scope: '' });
        break;
      case 'channel':
        this.patchFilters({ channel: '' });
        break;
      case 'credit':
        this.patchFilters({ credit: false });
        break;
      case 'date':
        this.patchFilters({ dateRange: '', dateFrom: '', dateTo: '' });
        break;
    }
  }

  clearAll(): void {
    const hadFiscal = !!this.filters().fiscalId;
    if (hadFiscal) {
      this.branches.set([]);
      this.loadBranchOptions('');
    }
    this.filters.set({ ...EMPTY_FILTERS });
    this.searchBox?.clear();
    this.commitFilters();
  }

  private patchFilters(patch: Partial<ListFilterState>): void {
    this.filters.update((f) => ({ ...f, ...patch }));
    this.commitFilters();
  }

  private commitFilters(): void {
    const state = this.filters();
    const apiFilters = this.toApiFilters(state);
    this.filtersState.set(apiFilters);
    this.fitColumns();
    this.paginationState.set({ page: 1, limit: this.paginationState().limit || 15 });
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: apiFilters.search?.trim() || null,
        customer_id: state.customer?.id ?? null,
        customer: state.customer?.label ?? null,
        fiscal_configuration_id: apiFilters.fiscal_configuration_id ?? null,
        billing_branch_id: apiFilters.billing_branch_id ?? null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.loadOrders();
    if (this.trendOpen() && this.canViewStats()) this.loadTrend();
    else this.trend.set(null);
  }

  private toApiFilters(state: ListFilterState): SalesOrderFilters {
    const filters: SalesOrderFilters = {};
    const search = state.search.trim();
    if (search) filters.search = search;
    if (state.customer) filters.customer_id = state.customer.id;
    if (state.dateFrom) filters.dateFrom = new Date(state.dateFrom).toISOString();
    if (state.dateTo) filters.dateTo = new Date(state.dateTo).toISOString();
    if (state.status) filters.status = state.status as SalesOrderStatus;
    if (state.payment === 'Pendiente' || state.payment === 'Pagado') filters.payment_status = state.payment;
    if (state.channel === 'pos_cobranza' || state.channel === 'manual' || state.channel === 'mixed') {
      filters.collection_channel = state.channel;
    }
    if (state.fiscalId) filters.fiscal_configuration_id = state.fiscalId;
    if (state.branchId) filters.billing_branch_id = state.branchId;
    if (state.credit) filters.is_credit = true;
    if (state.scope === 'inventory' || state.scope === 'services' || state.scope === 'combined') {
      filters.sale_scope = state.scope;
    }
    return filters;
  }

  fiscalOptionLabel(fc: FiscalConfiguration): string {
    const name = fc.razon_social?.trim() || 'Sin razón social';
    const rfc = fc.rfc?.trim();
    return rfc ? `${name} (${rfc})` : name;
  }

  private fiscalShortLabel(fc: FiscalConfiguration): string {
    return fc.razon_social?.trim() || fc.rfc?.trim() || 'Sin razón social';
  }

  branchOptionLabel(branch: Branch): string {
    return branch.code?.trim() || branch.display_name?.trim() || '—';
  }

  private optionLabel(options: { label: string; value: string }[], value: string): string {
    return options.find((option) => option.value === value)?.label ?? value;
  }

  private dateChipLabel(f: ListFilterState): string {
    if (f.dateRange && f.dateRange !== 'range') {
      return this.optionLabel(this.dateRangeOptions, f.dateRange);
    }
    const from = f.dateFrom ? this.shortDate(f.dateFrom) : '…';
    const to = f.dateTo ? this.shortDate(f.dateTo) : '…';
    return `${from} – ${to}`;
  }

  private shortDate(value: string): string {
    const [y, m, d] = value.split('-');
    return y && m && d ? `${d}/${m}/${y.slice(2)}` : value;
  }

  private fmt(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  // ---------- Tabla / acciones ------------------------------------------------

  onPageChange(event: IPaginationEvent): void {
    const page = Number(event.page) || 1;
    const limit = Number(event.limit) || this.paginationState().limit || 15;
    this.paginationState.set({ page, limit });
    this.table_config.update(c => ({ ...c, page, limit }));
    this.loadOrders();
  }

  onSortChange(event: ISortEvent): void {
    console.log('Sort changed:', event);
  }

  navigateToCreate(): void {
    this.dialog.open(CreateSalesOrderModalComponent, {
      width: '1200px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'create-purchase-order-modal'
    }).afterClosed().subscribe(result => {
      if (result) {
        this.loadOrders();
        if (this.trendOpen()) this.loadTrend();
      }
    });
  }

  openExportModal(): void {
    this.dialog
      .open(SalesOrderExportDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { filters: this.filtersState() },
      })
      .afterClosed()
      .subscribe((result: SalesOrderExportDialogResult | undefined) => {
        if (result?.downloaded) {
          this.toast.success('Reporte descargado');
        }
      });
  }

  navigateToDetail(order: SalesOrder): void {
    this.hideInvoicePop();
    this.dialog
      .open(SalesOrderDetailDialogComponent, {
        ...ORDER_DETAIL_DIALOG_OPTIONS,
        data: { orderId: order.id },
      })
      .afterClosed()
      .subscribe(() => {
        this.loadOrders();
        this.loadWaitingBackorders();
        if (this.trendOpen()) this.loadTrend();
      });
  }

  statusTone(status: string): LpTone {
    switch (status) {
      case 'Creada':
      case 'Reservada':
      case 'Lista para entrega':
      case 'Lista para envío':
      case 'En Camino':
      case 'En camión':
        return 'info';
      case 'En Selección': return 'warn';
      case 'Surtida':
      case 'Entregada':
        return 'good';
      case 'Entregada parcial': return 'warn';
      case 'Cancelada':
      case 'No entregada':
        return 'bad';
      default: return 'neutral';
    }
  }

  paymentTone(status: string | null | undefined): LpTone {
    switch (status) {
      case 'Pagado': return 'good';
      case 'Parcial': return 'warn';
      case 'Pendiente': return 'bad';
      default: return 'neutral';
    }
  }

  paymentMetaLabel(order: SalesOrder): string {
    return salesOrderListPaymentMetaLabel(order);
  }

  formatCurrency(amount: number): string {
    return this.taxCalculator.formatCurrency(amount);
  }

  private statNumber(value: number): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private bucketCount(key: StatKey): number {
    const stats = this.statsState().by_currency;
    return this.statNumber(stats.MXN[key].count) + this.statNumber(stats.USD[key].count);
  }

  private currencyAmount(currency: 'MXN' | 'USD'): number {
    return this.statNumber(this.statsState().by_currency[currency].amount);
  }

  private bucketAmount(key: StatKey, currency: 'MXN' | 'USD'): number {
    return this.statNumber(this.statsState().by_currency[currency][key].amount);
  }

  /** Monto principal: MXN (o USD si solo hay dólares). */
  private mainAmount(mxn: number, usd: number): string {
    if (mxn <= 0 && usd > 0) return `USD ${this.formatCurrency(usd)}`;
    return this.hasUsd() ? `MXN ${this.formatCurrency(mxn)}` : this.formatCurrency(mxn);
  }

  /** Nota corta con los dólares cuando hay MXN y USD juntos. */
  private usdMeta(usd: number): string | null {
    return usd > 0 && this.hasUsd() ? `+ USD ${this.formatCurrency(usd)}` : null;
  }

  private hintFor(text: string, mxn: number, usd: number): string {
    const parts = [text, `MXN ${this.formatCurrency(mxn)}`];
    if (usd > 0) parts.push(`USD ${this.formatCurrency(usd)}`);
    return parts.join(' · ');
  }

  formatDateHuman(date: string | Date): string {
    if (!date) return '';
    const formatted = formatApiDate(date, 'human');
    return formatted === '—' ? '' : formatted;
  }

  getOrderTotal(order: SalesOrder): number {
    return getSalesOrderTotal(order);
  }

  getOrderStatus(order: SalesOrder): string {
    return String(getSalesOrderStatus(order) || '—');
  }

  getOrderCustomerName(order: SalesOrder): string {
    return getSalesOrderListCustomerName(order);
  }

  getOrderCompanyName(order: SalesOrder): string {
    return getSalesOrderListCompanyName(order);
  }

  getFiscalLabel(order: SalesOrder): string {
    return getSalesOrderListFiscalLabel(order);
  }

  getBranchLabel(order: SalesOrder): string {
    return getSalesOrderListBranchLabel(order);
  }

  orderInvoice(order: SalesOrder): SalesOrderInvoiceShortcut | null {
    return order.invoice ?? order.downloads?.invoice ?? null;
  }

  invoiceBadgeLabel(invoice: SalesOrderInvoiceShortcut): string {
    const folio = [invoice.series, invoice.folio].filter(Boolean).join('-');
    return folio || 'CFDI';
  }

  invoiceStatusLabel(invoice: SalesOrderInvoiceShortcut): string {
    return getInvoiceStatusLabel(invoice);
  }

  invoiceTone(invoice: SalesOrderInvoiceShortcut): 'ok' | 'warn' | 'bad' | 'muted' {
    const label = `${invoice.sat_status || ''} ${invoice.stamp_status || ''}`.toLowerCase();
    if (label.includes('vigente') || invoice.stamp_status === 'stamped') return 'ok';
    if (label.includes('error')) return 'bad';
    if (label.includes('cancel') && !label.includes('pending')) return 'bad';
    if (label.includes('pending') || label.includes('pendiente')) return 'warn';
    return 'muted';
  }

  invoiceLpTone(invoice: SalesOrderInvoiceShortcut): LpTone {
    switch (this.invoiceTone(invoice)) {
      case 'ok': return 'good';
      case 'warn': return 'warn';
      case 'bad': return 'bad';
      default: return 'neutral';
    }
  }

  showInvoicePop(event: MouseEvent, invoice: SalesOrderInvoiceShortcut): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 280;
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
    this.invoicePop.set({ top: rect.bottom - 2, left, invoice });
  }

  hideInvoicePop(): void {
    this.invoicePop.set(null);
  }

  openInvoiceInSat(event: MouseEvent, invoice: SalesOrderInvoiceShortcut): void {
    event.preventDefault();
    event.stopPropagation();
    const uuid = invoice.uuid?.trim();
    if (!uuid) return;
    const params = new URLSearchParams({
      id: uuid,
      re: invoice.rfc_emisor?.trim() || '',
      rr: invoice.rfc_receptor?.trim() || '',
      tt: (Number(invoice.total) || 0).toFixed(6),
    });
    window.open(
      `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?${params.toString()}`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  getSaleScopeLabel(order: SalesOrder): string {
    if (order.sale_scope === 'services') return 'Servicios';
    if (order.sale_scope === 'combined') return 'Prod. y serv.';
    return 'Inventario';
  }
}
