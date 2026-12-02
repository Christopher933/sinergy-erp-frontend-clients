import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  TemplateRef,
  ViewChild,
  WritableSignal,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ChevronRight, LucideAngularModule, Plus } from 'lucide-angular';
import { QuotationService } from '../../services/quotation.service';
import { Quotation, QuotationFilters, QuotationType } from '../../models/quotation.model';
import { QuotationDetailDialogComponent } from '../../components/quotation-detail-dialog/quotation-detail-dialog.component';
import { CreateSalesOrderModalComponent } from '../../../sales-orders/components/create-sales-order-modal/create-sales-order-modal.component';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { LocalDatePipe } from '../../../../core/pipes/local-date.pipe';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { ISelect, SelectComponent } from '../../../../core/components/select/select.component';
import { MobileFilterSheetComponent } from '../../../../core/components/mobile-filter-sheet/mobile-filter-sheet.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { IColumn, IDatatableConfig, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { TaxCalculatorService } from '../../../purchase-orders/services/tax-calculator.service';
import { formatApiDate } from '../../../../core/utils/api-datetime.util';
import { QUOTATION_PERMISSIONS } from '../../config/permissions.config';
import { formatPosUserName } from '../../../sales-orders/utils/pos-user-display.util';
import { PosUserSummary } from '../../../sales-orders/models/sales-order.model';
import {
  getSalesOrderListBranchLabel,
  getSalesOrderListCompanyName,
  getSalesOrderListCustomerName,
  getSalesOrderListFiscalLabel,
} from '../../../sales-orders/utils/sales-order-display.util';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Branch } from '../../../settings/models/branch.model';

type DateRange = '' | 'today' | 'week' | 'month' | 'range';
type FilterKey = 'search' | 'fiscal' | 'branch' | 'status' | 'type' | 'seller' | 'date';

interface Option {
  id: string;
  label: string;
}

const STATUS_OPTIONS: Option[] = [
  { id: 'Creada', label: 'Creada' },
  { id: 'Convertida', label: 'Convertida' },
  { id: 'Cancelada', label: 'Cancelada' },
];

const TYPE_OPTIONS: Option[] = [
  { id: 'POS', label: 'POS' },
  { id: 'MANUAL', label: 'Manual' },
];

const DATE_OPTIONS: Option[] = [
  { id: 'today', label: 'Hoy' },
  { id: 'week', label: 'Esta semana' },
  { id: 'month', label: 'Este mes' },
  { id: 'range', label: 'Rango' },
];

@Component({
  selector: 'app-quotation-list',
  standalone: true,
  imports: [
    CommonModule,
    DatatableWrapperComponent,
    EmptyStageComponent,
    SearchComponent,
    SelectComponent,
    MobileFilterSheetComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    LucideAngularModule,
    LocalDatePipe,
  ],
  // LocalDatePipe usa DatePipe por dentro (fechas YYYY-MM-DD sin corrimiento de zona).
  providers: [DatePipe],
  templateUrl: './quotation-list.component.html',
  styleUrl: './quotation-list.component.scss',
})
export class QuotationListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  /** Columnas opcionales; se ocultan en este orden cuando la tabla no cabe. */
  private static readonly COLLAPSE_ORDER = ['quotation_type', 'expires_at', 'billing_branch', 'assigned_seller_user'];

  private static readonly ALL_COLUMNS: IColumn[] = [
    { name: 'Folio', prop: 'folio', sortable: true, canAutoResize: true, width: 130 },
    { name: 'Cliente', prop: 'customer', sortable: true, canAutoResize: true, width: 200 },
    { name: 'Vendedor', prop: 'assigned_seller_user', sortable: false, canAutoResize: true, width: 150 },
    { name: 'Sucursal', prop: 'billing_branch', sortable: false, canAutoResize: true, width: 160 },
    { name: 'Tipo', prop: 'quotation_type', sortable: false, canAutoResize: true, width: 80 },
    { name: 'Estado', prop: 'general_status', sortable: true, canAutoResize: true, width: 120 },
    { name: 'Total', prop: 'total', sortable: true, canAutoResize: true, width: 115 },
    { name: 'Vence', prop: 'expires_at', sortable: false, canAutoResize: true, width: 105 },
    { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 36 },
  ];

  /** Las celdas renderizadas salen más anchas que el ancho configurado (padding). */
  private static readonly RENDER_SLACK = 1.14;

  readonly Math = Math;
  /** Esqueletos de tarjeta mientras carga (< 1280px). */
  readonly cardSkeletonSlots = [1, 2, 3, 4];
  readonly ChevronRight = ChevronRight;
  readonly Plus = Plus;

  private readonly host = inject(ElementRef<HTMLElement>);
  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  private rows = signal<Quotation[]>([]);
  private filters = signal<QuotationFilters>({});
  private pagination = signal({ page: 1, limit: 15 });
  private totalResults = signal(0);
  loading = signal(true);
  statsReady = signal(false);

  // Estado de los filtros (fuente de verdad de la barra, los chips y la URL).
  readonly searchTerm = signal('');
  readonly statusFilter = signal('');
  readonly typeFilter = signal<QuotationType | ''>('');
  readonly fiscalFilter = signal('');
  readonly branchFilter = signal('');
  readonly sellerFilter = signal('');
  readonly dateRange = signal<DateRange>('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');

  readonly fiscalConfigurations = signal<FiscalConfiguration[]>([]);
  private readonly loadedBranches = signal<Branch[]>([]);
  readonly sellers = signal<PosUserSummary[]>([]);

  canCreate = false;
  canViewAll = false;
  canViewAllBranches = false;
  restrictBranchIds: string[] | null = null;

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: QuotationListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: true,
    page: 1,
    limit: 15,
    totalResults: 0,
    loading: true,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron cotizaciones' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly branches = computed(() => {
    const allowed = this.restrictBranchIds;
    const all = this.loadedBranches();
    return allowed ? all.filter((branch) => allowed.includes(branch.id)) : all;
  });

  // ---------- Selects ------------------------------------------------------------
  readonly fiscalSelect = computed<ISelect>(() => ({
    placeholder: 'Razón social',
    all: true,
    all_message: 'Razón social: todas',
    data: this.fiscalConfigurations().map((fc) => ({ id: fc.id, label: fiscalOptionLabel(fc) })),
    value: 'id',
    option: 'label',
    value_default: this.fiscalFilter() || null,
  }));

  readonly branchSelect = computed<ISelect>(() => ({
    placeholder: 'Sucursal',
    all: true,
    all_message: this.restrictBranchIds ? 'Tus sucursales' : 'Sucursal: todas',
    data: this.branches().map((branch) => ({ id: branch.id, label: branchOptionLabel(branch) })),
    value: 'id',
    option: 'label',
    value_default: this.branchFilter() || null,
  }));

  readonly statusSelect = computed<ISelect>(() => ({
    placeholder: 'Estado',
    all: true,
    all_message: 'Estado: todos',
    data: STATUS_OPTIONS,
    value: 'id',
    option: 'label',
    value_default: this.statusFilter() || null,
  }));

  readonly typeSelect = computed<ISelect>(() => ({
    placeholder: 'Tipo',
    all: true,
    all_message: 'Tipo: todos',
    data: TYPE_OPTIONS,
    value: 'id',
    option: 'label',
    value_default: this.typeFilter() || null,
  }));

  readonly sellerSelect = computed<ISelect>(() => ({
    placeholder: 'Vendedor',
    all: true,
    all_message: 'Vendedor: todos',
    data: this.sellers().map((seller) => ({ id: seller.id, label: formatPosUserName(seller) })),
    value: 'id',
    option: 'label',
    value_default: this.sellerFilter() || null,
  }));

  readonly dateSelect = computed<ISelect>(() => ({
    placeholder: 'Fecha',
    all: true,
    all_message: 'Fecha: todas',
    data: DATE_OPTIONS,
    value: 'id',
    option: 'label',
    value_default: this.dateRange() || null,
  }));

  // ---------- Stats (de los datos ya cargados) ----------------------------------
  readonly stats = computed((): StatStripItem[] => {
    const rows = this.rows();
    const now = Date.now();
    const sum = (list: Quotation[]) => list.reduce((acc, row) => acc + this.getTotal(row), 0);
    const created = rows.filter((row) => row.general_status === 'Creada');
    const expired = created.filter((row) => isExpired(row, now));
    const current = created.filter((row) => !isExpired(row, now));
    const converted = rows.filter((row) => row.general_status === 'Convertida');
    const cancelled = rows.filter((row) => row.general_status === 'Cancelada');
    const onPage = rows.length ? `en esta página (${rows.length})` : 'en esta página';
    return [
      {
        key: null,
        label: 'Cotizaciones',
        count: this.totalResults(),
        amount: this.formatCurrency(sum(rows)),
        meta: 'monto de esta página',
        hint: 'La cantidad es el total del filtro; el monto es de la página visible.',
      },
      {
        key: 'Creada',
        label: 'Vigentes',
        count: current.length,
        amount: this.formatCurrency(sum(current)),
        meta: onPage,
        hint: 'Creadas que no han vencido, de la página visible. Clic para ver solo creadas.',
      },
      {
        key: 'expired',
        label: 'Vencidas',
        count: expired.length,
        amount: this.formatCurrency(sum(expired)),
        meta: onPage,
        hint: 'Creadas con fecha de vencimiento pasada, de la página visible.',
        tone: 'late',
        clickable: false,
      },
      {
        key: 'Convertida',
        label: 'Convertidas',
        count: converted.length,
        amount: this.formatCurrency(sum(converted)),
        meta: onPage,
        hint: 'Convertidas a orden de venta, de la página visible.',
        tone: 'good',
      },
      {
        key: 'Cancelada',
        label: 'Canceladas',
        count: cancelled.length,
        amount: this.formatCurrency(sum(cancelled)),
        meta: onPage,
        hint: 'Canceladas de la página visible.',
      },
    ];
  });

  // ---------- Chips ---------------------------------------------------------------
  readonly activeChips = computed((): FilterChip[] => {
    const chips: FilterChip[] = [];
    const search = this.searchTerm().trim();
    if (search) chips.push({ key: 'search', label: `Búsqueda: ${search}` });
    const fiscalId = this.fiscalFilter();
    if (fiscalId) {
      const fc = this.fiscalConfigurations().find((item) => item.id === fiscalId);
      chips.push({ key: 'fiscal', label: fc ? fiscalOptionLabel(fc) : 'Razón social' });
    }
    const branchId = this.branchFilter();
    if (branchId) {
      const branch = this.loadedBranches().find((item) => item.id === branchId);
      chips.push({ key: 'branch', label: `Sucursal: ${branch ? branchOptionLabel(branch) : '…'}` });
    }
    if (this.statusFilter()) chips.push({ key: 'status', label: `Estado: ${this.statusFilter()}` });
    if (this.typeFilter()) chips.push({ key: 'type', label: `Tipo: ${this.typeLabel(this.typeFilter())}` });
    const sellerId = this.sellerFilter();
    if (sellerId) {
      const seller = this.sellers().find((item) => item.id === sellerId);
      chips.push({ key: 'seller', label: `Vendedor: ${seller ? formatPosUserName(seller) : '…'}` });
    }
    const dateLabel = this.dateChipLabel();
    if (dateLabel) chips.push({ key: 'date', label: dateLabel });
    return chips;
  });

  /** Filtros que viven dentro de la hoja "Filtros" en pantallas táctiles. */
  readonly sheetFilterCount = computed(() => this.activeChips().filter((chip) => chip.key !== 'search').length);

  readonly subtitle = computed(() => {
    const parts: string[] = [];
    if (!this.canViewAll) parts.push('Tus cotizaciones como vendedor o comisionado');
    if (!this.canViewAllBranches) parts.push('Solo sucursales asignadas');
    return parts.length ? parts.join(' · ') : 'Propuestas a clientes y su conversión a orden de venta';
  });

  constructor(
    private quotationService: QuotationService,
    private dialog: MatDialog,
    private auth: AuthService,
    private taxCalculator: TaxCalculatorService,
    private fiscalConfigurationService: FiscalConfigurationService,
    private branchService: BranchService,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    const params = this.route.snapshot.queryParamMap;
    this.searchTerm.set(params.get('search')?.trim() || '');
    this.statusFilter.set(quotationStatusFromQuery(params.get('status')));
    this.typeFilter.set(quotationTypeFromQuery(params.get('type')));
    const from = dateInputFromQuery(params.get('from'));
    const to = dateInputFromQuery(params.get('to'));
    if (from || to) {
      this.dateRange.set('range');
      this.dateFrom.set(from);
      this.dateTo.set(to);
    }
    this.sellerFilter.set(params.get('seller')?.trim() || '');
    const queryFiscal = params.get('fiscal_configuration_id')?.trim() || '';
    const queryBranch = params.get('billing_branch_id')?.trim() || '';
    const defaultFiscal = this.auth.getDefaultListFiscalConfigurationId() || '';
    const defaultBranch = this.auth.getDefaultListBillingBranchId() || '';
    this.fiscalFilter.set(queryFiscal || defaultFiscal);
    const fiscalIsDefault = !queryFiscal || queryFiscal === defaultFiscal;
    this.branchFilter.set(queryBranch || (fiscalIsDefault ? defaultBranch : ''));
    this.filters.set(this.buildFilters());
    const page = pageFromQuery(params.get('page'));
    if (page > 1) {
      this.pagination.set({ page, limit: 15 });
      this.table_config.update((config) => ({ ...config, page }));
    }
  }

  ngOnInit(): void {
    this.canCreate = this.auth.hasPermission(QUOTATION_PERMISSIONS.create);
    this.canViewAll = this.auth.hasGrantedPermission(QUOTATION_PERMISSIONS.viewAll);
    this.canViewAllBranches = this.auth.hasGrantedPermission(QUOTATION_PERMISSIONS.viewAllBranches);
    this.restrictBranchIds = this.canViewAllBranches
      ? null
      : this.auth.getAssignedBranches().map((branch) => branch.id);
    if (!this.canViewAll) this.sellerFilter.set('');
    if (this.canViewAll) {
      this.quotationService.getSellers().subscribe({
        next: (res) => {
          this.sellers.set(
            (res.sellers ?? []).map((seller) => ({
              id: seller.id,
              first_name: seller.first_name,
              last_name: seller.last_name,
              pos_user_code: seller.pos_user_code == null ? null : Number(seller.pos_user_code),
            })),
          );
        },
        error: () => this.sellers.set([]),
      });
    }
    this.loadFiscalConfigurations();
    this.loadBranches(this.fiscalFilter());
    this.filters.set(this.buildFilters());
    this.writeListQuery(this.filters(), this.pagination().page);
    this.load();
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

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  private fitColumns(available: number): void {
    if (!available) return;
    const hidden = new Set<string>();
    const widthOf = () =>
      QuotationListComponent.ALL_COLUMNS
        .filter((column) => !hidden.has(column.prop))
        .reduce((sum, column) => sum + (column.width ?? 0), 0) * QuotationListComponent.RENDER_SLACK;
    for (const prop of QuotationListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: QuotationListComponent.ALL_COLUMNS.filter((column) => !hidden.has(column.prop)),
    }));
  }

  // ---------- Datos -----------------------------------------------------------------
  load(): void {
    this.loading.set(true);
    this.table_config.update((c) => ({ ...c, loading: true }));
    this.quotationService.getQuotations(this.filters(), this.pagination()).subscribe({
      next: (res) => {
        const data = res.data || [];
        const page = Number(res.page) || this.pagination().page;
        const limit = Number(res.limit) || this.pagination().limit;
        const total = res.total || 0;
        const totalPages = Number(res.totalPages) || Math.ceil(total / Math.max(limit, 1));
        this.rows.set(data);
        this.totalResults.set(total);
        this.table_config.update((c) => ({
          ...c,
          rows: data,
          totalResults: total,
          page,
          limit,
          hasNext: page < totalPages,
          loading: false,
        }));
        this.statsReady.set(true);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.table_config.update((c) => ({ ...c, loading: false }));
      },
    });
  }

  private loadFiscalConfigurations(): void {
    this.fiscalConfigurationService.listFiscalConfigurations({ status: 'active', limit: 100 }).subscribe({
      next: (res) => this.fiscalConfigurations.set(Array.isArray(res) ? res : (res.data ?? [])),
      error: () => this.fiscalConfigurations.set([]),
    });
  }

  private loadBranches(fiscalId: string): void {
    const source = fiscalId ? this.branchService.getBranches(fiscalId) : this.branchService.getAllBranches();
    source.subscribe({
      next: (branches) => {
        this.loadedBranches.set(Array.isArray(branches) ? branches : []);
        // Una sucursal fuera de las permitidas no se puede filtrar.
        const selected = this.branchFilter();
        if (selected && this.branches().every((branch) => branch.id !== selected)) {
          this.branchFilter.set('');
          this.applyFilters();
        }
      },
      error: () => this.loadedBranches.set([]),
    });
  }

  // ---------- Filtros ---------------------------------------------------------------
  onSearchChange(value: string): void {
    const next = (value || '').trim();
    if (next === this.searchTerm()) return;
    this.searchTerm.set(next);
    this.applyFilters();
  }

  onFiscalChange(event: { value: string | null }): void {
    const next = event?.value || '';
    if (next === this.fiscalFilter()) return;
    this.fiscalFilter.set(next);
    this.branchFilter.set('');
    this.loadBranches(next);
    this.applyFilters();
  }

  onBranchChange(event: { value: string | null }): void {
    this.setFilter(this.branchFilter, event?.value || '');
  }

  onStatusChange(event: { value: string | null }): void {
    this.setFilter(this.statusFilter, quotationStatusFromQuery(event?.value));
  }

  onTypeChange(event: { value: string | null }): void {
    this.setFilter(this.typeFilter, quotationTypeFromQuery(event?.value));
  }

  onSellerChange(event: { value: string | null }): void {
    this.setFilter(this.sellerFilter, event?.value || '');
  }

  onDateRangeChange(event: { value: string | null }): void {
    const value = (event?.value || '') as DateRange;
    this.dateRange.set(value);
    const today = new Date();
    switch (value) {
      case 'today':
        this.dateFrom.set(fmt(today));
        this.dateTo.set(fmt(today));
        break;
      case 'week': {
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - today.getDay());
        this.dateFrom.set(fmt(weekStart));
        this.dateTo.set(fmt(today));
        break;
      }
      case 'month':
        this.dateFrom.set(fmt(new Date(today.getFullYear(), today.getMonth(), 1)));
        this.dateTo.set(fmt(today));
        break;
      case 'range':
        // Se aplica cuando el usuario elige las fechas.
        return;
      default:
        this.dateFrom.set('');
        this.dateTo.set('');
    }
    this.applyFilters();
  }

  onDateInput(which: 'from' | 'to', value: string): void {
    (which === 'from' ? this.dateFrom : this.dateTo).set(value || '');
    this.applyFilters();
  }

  /** Clic en la tira de stats: filtra por estado (null = todas). */
  onStatSelect(key: string | null): void {
    const next = quotationStatusFromQuery(key);
    this.setFilter(this.statusFilter, next === this.statusFilter() ? '' : next);
  }

  removeChip(key: string): void {
    switch (key as FilterKey) {
      case 'search':
        this.searchTerm.set('');
        break;
      case 'fiscal':
        this.fiscalFilter.set('');
        this.branchFilter.set('');
        this.loadBranches('');
        break;
      case 'branch':
        this.branchFilter.set('');
        break;
      case 'status':
        this.statusFilter.set('');
        break;
      case 'type':
        this.typeFilter.set('');
        break;
      case 'seller':
        this.sellerFilter.set('');
        break;
      case 'date':
        this.dateRange.set('');
        this.dateFrom.set('');
        this.dateTo.set('');
        break;
    }
    this.applyFilters();
  }

  clearAll(): void {
    const hadFiscal = !!this.fiscalFilter();
    this.searchTerm.set('');
    this.fiscalFilter.set('');
    this.branchFilter.set('');
    this.statusFilter.set('');
    this.typeFilter.set('');
    this.sellerFilter.set('');
    this.dateRange.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
    if (hadFiscal) this.loadBranches('');
    this.applyFilters();
  }

  private setFilter<T extends string>(target: WritableSignal<T>, value: T): void {
    if (target() === value) return;
    target.set(value);
    this.applyFilters();
  }

  private applyFilters(): void {
    const next = this.buildFilters();
    this.filters.set(next);
    this.pagination.update((p) => ({ page: 1, limit: p.limit }));
    this.writeListQuery(next, 1);
    this.load();
  }

  private buildFilters(): QuotationFilters {
    const search = this.searchTerm().trim();
    const from = this.dateFrom();
    const to = this.dateTo();
    return {
      ...(search ? { search } : {}),
      ...(this.statusFilter() ? { general_status: this.statusFilter() } : {}),
      ...(this.typeFilter() ? { quotation_type: this.typeFilter() as QuotationType } : {}),
      ...(from ? { created_from: new Date(from).toISOString() } : {}),
      ...(to ? { created_to: new Date(to).toISOString() } : {}),
      ...(this.sellerFilter() ? { assigned_seller_user_id: this.sellerFilter() } : {}),
      ...(this.fiscalFilter() ? { fiscal_configuration_id: this.fiscalFilter() } : {}),
      ...(this.branchFilter() ? { billing_branch_id: this.branchFilter() } : {}),
    };
  }

  private dateChipLabel(): string {
    const range = this.dateRange();
    if (range === 'today') return 'Fecha: hoy';
    if (range === 'week') return 'Fecha: esta semana';
    if (range === 'month') return 'Fecha: este mes';
    const from = this.dateFrom();
    const to = this.dateTo();
    if (from && to) return `Fecha: ${shortDate(from)} – ${shortDate(to)}`;
    if (from) return `Desde ${shortDate(from)}`;
    if (to) return `Hasta ${shortDate(to)}`;
    return '';
  }

  onPageChange(event: IPaginationEvent): void {
    const page = Number(event.page) || 1;
    const limit = Number(event.limit) || 15;
    this.pagination.set({ page, limit });
    this.writeListQuery(this.filters(), page);
    this.load();
  }

  private writeListQuery(filters: QuotationFilters, page: number): void {
    const status = typeof filters.general_status === 'string' ? filters.general_status : '';
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: filters.search?.trim() || null,
        status: quotationStatusFromQuery(status) || null,
        type: quotationTypeFromQuery(filters.quotation_type) || null,
        fiscal_configuration_id: filters.fiscal_configuration_id?.trim() || null,
        billing_branch_id: filters.billing_branch_id?.trim() || null,
        from: dateInputFromQuery(filters.created_from) || null,
        to: dateInputFromQuery(filters.created_to) || null,
        seller: filters.assigned_seller_user_id?.trim() || null,
        page: page > 1 ? String(page) : null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onSortChange(_event: ISortEvent): void {}

  // ---------- Acciones -------------------------------------------------------------
  openCreate(): void {
    this.dialog
      .open(CreateSalesOrderModalComponent, {
        width: '1200px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'create-purchase-order-modal',
        data: { asQuotation: true },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) this.load();
      });
  }

  openDetail(row: Quotation): void {
    this.dialog
      .open(QuotationDetailDialogComponent, {
        ...ORDER_DETAIL_DIALOG_OPTIONS,
        data: { quotationId: row.id },
      })
      .afterClosed()
      .subscribe(() => this.load());
  }

  // ---------- Presentación ---------------------------------------------------------
  folio(row: Quotation): string {
    return row.folio || row.id.substring(0, 8);
  }

  customerName(row: Quotation): string {
    return getSalesOrderListCustomerName(row as any, '—');
  }

  companyName(row: Quotation): string {
    return getSalesOrderListCompanyName(row as any);
  }

  fiscalLabel(row: Quotation): string {
    return getSalesOrderListFiscalLabel(row as any);
  }

  branchLabel(row: Quotation): string {
    return getSalesOrderListBranchLabel(row as any);
  }

  sellerLabel(row: Quotation): string {
    return formatPosUserName(row.assigned_seller_user ?? row.seller_user ?? undefined);
  }

  /** Segunda línea del cliente: empresa y, si se ocultaron sus columnas, vendedor y sucursal. */
  customerSub(row: Quotation): string {
    const parts = [this.companyName(row)];
    if (!this.showColumn('assigned_seller_user')) {
      parts.push(this.sellerLabel(row));
      if (!this.showColumn('billing_branch')) parts.push(this.branchLabel(row));
    }
    return parts.filter((part) => part && part !== '—').join(' · ');
  }

  /** Segunda línea del folio: fecha de creación y, si se ocultó su columna, el tipo. */
  folioSub(row: Quotation): string {
    const parts = [this.formatDateHuman(row.created_at)];
    if (!this.showColumn('quotation_type')) parts.push(this.typeLabel(row.quotation_type));
    return parts.filter(Boolean).join(' · ');
  }

  isExpired(row: Quotation): boolean {
    return row.general_status === 'Creada' && isExpired(row, Date.now());
  }

  expiryLabel(row: Quotation): string {
    if (!row.expires_at) return '';
    const date = this.formatDateHuman(row.expires_at);
    return this.isExpired(row) ? `Venció ${date}` : `Vence ${date}`;
  }

  statusTone(row: Quotation): string {
    if (this.isExpired(row)) return 'warn';
    switch (row.general_status) {
      case 'Creada':
        return 'info';
      case 'Convertida':
        return 'good';
      case 'Cancelada':
        return 'bad';
      default:
        return 'neutral';
    }
  }

  statusLabel(row: Quotation): string {
    return this.isExpired(row) ? 'Vencida' : row.general_status;
  }

  typeLabel(type: string): string {
    return type === 'POS' ? 'POS' : 'Manual';
  }

  formatCurrency(amount: number | string | undefined): string {
    return this.taxCalculator.formatCurrency(Number(amount || 0));
  }

  formatDateHuman(date: string | Date | undefined | null): string {
    if (!date) return '';
    const formatted = formatApiDate(date, 'human');
    return formatted === '—' ? '' : formatted;
  }

  getTotal(row: Quotation): number {
    return Number(row.total || 0);
  }
}

function isExpired(row: Quotation, now: number): boolean {
  if (row.general_status !== 'Creada' || !row.expires_at) return false;
  const time = new Date(row.expires_at).getTime();
  return !Number.isNaN(time) && time < now;
}

function fiscalOptionLabel(fc: FiscalConfiguration): string {
  const name = fc.razon_social?.trim() || 'Sin razón social';
  const rfc = fc.rfc?.trim();
  return rfc ? `${name} (${rfc})` : name;
}

function branchOptionLabel(branch: Branch): string {
  return branch.code?.trim() || branch.display_name?.trim() || '—';
}

function fmt(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function shortDate(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year.slice(2)}` : value;
}

function quotationStatusFromQuery(value: string | null | undefined): string {
  const raw = value?.trim() || '';
  return raw === 'Creada' || raw === 'Convertida' || raw === 'Cancelada' ? raw : '';
}

function quotationTypeFromQuery(value: string | null | undefined): QuotationType | '' {
  return value === 'POS' || value === 'MANUAL' ? value : '';
}

function dateInputFromQuery(value: string | null | undefined): string {
  const raw = value?.trim() || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (!raw || Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function pageFromQuery(value: string | null | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : 1;
}
