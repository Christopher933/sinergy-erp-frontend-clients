import { AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ContractService } from '../../services/contract.service';
import {
  Contract,
  ContractListFilters,
  ContractOverdueBucket,
  ContractStats,
  EMPTY_CONTRACT_STATS,
  EMPTY_OVERDUE_BUCKET,
  NextPaymentKind,
} from '../../models/contract.model';
import { DatatableWrapperComponent, rememberedAutoFitLimit } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { PropertyService } from '../../../properties/services/property.service';
import { PropertyEditModalComponent } from '../../../properties/components/property-edit-modal/property-edit-modal.component';
import { ContractCreateModalComponent } from '../../components/contract-create-modal/contract-create-modal.component';
import { contractSaleBadge } from '../../utils/contract-sale-type';
import { CONTRACT_CREATE_DIALOG_CONFIG, PROPERTY_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  formatPolluxAmount,
  formatPolluxMoney,
  resolvePolluxCurrency,
} from '../../../../core/utils/pollux-money.util';
import { AlertCircle, ChevronRight, Download, Plus, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import { CustomerGroupDropdownComponent } from '../../../customers/components/customer-group-dropdown/customer-group-dropdown.component';
import { CustomerGroupFetchService } from '../../../customers/services/customer-group-fetch.service';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { LocalDatePipe } from '../../../../core/pipes/local-date.pipe';
import { MobileFilterSheetComponent } from '../../../../core/components/mobile-filter-sheet/mobile-filter-sheet.component';

@Component({
  selector: 'app-contracts-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    DatatableWrapperComponent,
    SearchComponent,
    LucideAngularModule,
    MatTooltipModule,
    CustomerGroupDropdownComponent,
    EmptyStageComponent,
    LocalDatePipe,
    MobileFilterSheetComponent,
  ],
  providers: [DatePipe],
  templateUrl: './contracts-list.component.html',
  styleUrl: './contracts-list.component.scss'
})
export class ContractsListComponent implements AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;
  @ViewChild('mobileSentinel') set mobileSentinel(ref: ElementRef<HTMLElement> | undefined) {
    this.observeMobileSentinel(ref);
  }

  /** Optional columns, dropped in this order when the table runs out of room. */
  private static readonly COLLAPSE_ORDER = ['group', 'contract_date', 'total_price'];

  private static readonly ALL_COLUMNS = [
    { name: 'Contrato', prop: 'contract_number', sortable: true, canAutoResize: true, width: 135 },
    { name: 'Cliente', prop: 'customer', sortable: false, canAutoResize: true, width: 175 },
    { name: 'Grupo', prop: 'group', sortable: false, canAutoResize: true, width: 115 },
    { name: 'Lote', prop: 'property', sortable: false, canAutoResize: true, width: 110 },
    { name: 'Inicio', prop: 'contract_date', sortable: true, canAutoResize: true, width: 85 },
    { name: 'Precio', prop: 'total_price', sortable: true, canAutoResize: true, width: 120 },
    { name: 'Saldo pendiente', prop: 'remaining_balance', sortable: true, canAutoResize: true, width: 160 },
    { name: 'Siguiente pago', prop: 'next_payment_date', sortable: true, canAutoResize: true, width: 150 },
    { name: 'Estado', prop: 'status', sortable: true, canAutoResize: true, width: 95 },
    { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 36 },
  ];

  /** Rendered cells come out wider than the configured widths (padding, badges). */
  private static readonly RENDER_SLACK = 1.14;

  private readonly host = inject(ElementRef<HTMLElement>);
  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.fitColumns(body.clientWidth));
    this.resizeObserver.observe(body);
  }

  private fitColumns(available: number): void {
    if (!available) return;
    const hidden = new Set<string>();
    const widthOf = () => ContractsListComponent.ALL_COLUMNS
      .filter((column) => !hidden.has(column.prop))
      .reduce((sum, column) => sum + column.width, 0) * ContractsListComponent.RENDER_SLACK;
    for (const prop of ContractsListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: ContractsListComponent.ALL_COLUMNS.filter((column) => !hidden.has(column.prop)),
    }));
  }

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: ContractsListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: true,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron contratos' },
    columnMode: 'force',
    reorderable: false,
  });

  AlertCircle = AlertCircle;
  readonly ChevronRight = ChevronRight;
  readonly Plus = Plus;
  readonly X = X;
  Download = Download;
  readonly Math = Math;
  readonly formatRowAmount = formatPolluxAmount;
  readonly resolveCurrency = resolvePolluxCurrency;
  readonly skeletonSlots = [0, 1, 2, 3];
  readonly cardSkeletonSlots = [0, 1, 2, 3, 4];
  readonly mobileFeed = signal<Contract[]>([]);
  readonly loadingMore = signal(false);
  search = '';
  selectedGroupId: string | null = null;
  downPaymentFinanced = false;
  selectedGroupName: string | null = null;
  currentSort: ISortEvent | null = null;
  stats = signal<ContractStats>(EMPTY_CONTRACT_STATS);
  statsLoading = signal(true);
  activeFilter = signal<string | null>(null);
  private destroy$ = new Subject<void>();
  private lastQueryParams: string = '';
  private lastFilterKey = '';
  private listRequestId = 0;
  private statsRequestId = 0;
  private mobilePage = 1;
  private mobileObserver?: IntersectionObserver;
  private mobileSentinelEl?: HTMLElement;

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private contractService: ContractService,
    private propertyService: PropertyService,
    private dialog: MatDialog,
    private interceptorService: InterceptorService,
    private toast: ToastService,
    private customerGroupFetch: CustomerGroupFetchService
  ) {
    this.customerGroupFetch.fetchGroups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (groups) => {
        if (this.selectedGroupId) {
          this.selectedGroupName = groups.find((group) => group.id === this.selectedGroupId)?.name ?? null;
        }
      },
      error: () => undefined,
    });

    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe((query) => {
      // Clave con los valores por defecto ya aplicados: agregar "page=1", "limit" o
      // "search=" vacío a la URL no cambia la lista y no debe recargarla (doble carga).
      const normalized: Record<string, unknown> = { ...query };
      normalized['search'] = String(query?.search ?? '').trim();
      normalized['page'] = Number(query?.page) || 1;
      normalized['limit'] = Number(query?.limit) || rememberedAutoFitLimit(20);
      const queryString = JSON.stringify(
        Object.keys(normalized).sort().reduce((acc, key) => ({ ...acc, [key]: normalized[key] }), {}),
      );

      if (queryString === this.lastQueryParams) {
        return;
      }
      this.lastQueryParams = queryString;

      this.search = query?.search ?? '';
      this.downPaymentFinanced = query?.downPaymentFinanced === 'true';
      this.selectedGroupId = query?.group_id ?? null;
      if (!this.selectedGroupId) {
        this.selectedGroupName = null;
      } else {
        this.selectedGroupName =
          this.customerGroupFetch.getCachedGroups().find((group) => group.id === this.selectedGroupId)?.name
          ?? this.selectedGroupName;
      }

      const page = query?.page ? Number(query.page) : 1;
      // Sin límite en la URL: las filas que cupieron la última vez (evita recargar al ajustar).
      const limit = query?.limit ? Number(query.limit) : rememberedAutoFitLimit(20);

      this.table_config.update(c => ({
        ...c,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 20 : limit,
      }));

      if (query?.status === 'completado') {
        this.activeFilter.set('completed');
      } else if (query?.status === 'activo') {
        this.activeFilter.set('pending');
      } else if (query?.hasOverdue === 'true') {
        this.activeFilter.set('overdue');
      } else if (!query?.status && !query?.hasOverdue) {
        this.activeFilter.set('total');
      } else {
        this.activeFilter.set(null);
      }

      if (!query?.page || !query?.limit) {
        // Solo completa la URL; la carga ocurre cuando vuelva a llegar con page y limit.
        this.lastQueryParams = '';
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: this.buildUrlParams({ page, limit }),
          replaceUrl: true
        });
        return;
      }

      const filters = this.buildApiFilters();
      const filterKey = JSON.stringify(filters);
      const reloadStats = filterKey !== this.lastFilterKey;
      this.lastFilterKey = filterKey;

      this.getContracts();
      if (reloadStats) {
        this.loadStats();
      }
    });
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.mobileObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadStats() {
    const requestId = ++this.statsRequestId;
    this.statsLoading.set(true);
    this.contractService.getContractStats(this.buildApiFilters()).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (stats) => {
        if (requestId !== this.statsRequestId) {
          return;
        }
        const normalized = this.normalizeStats(stats);
        this.stats.set(normalized);
        this.statsLoading.set(false);
      },
      error: (error) => {
        if (requestId !== this.statsRequestId) {
          return;
        }
        this.stats.set(EMPTY_CONTRACT_STATS);
        this.statsLoading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron cargar las estadísticas de contratos'));
      }
    });
  }

  applyFilter(filter: 'total' | 'completed' | 'pending' | 'overdue') {
    const queryParams: Record<string, string | number | undefined> = {
      page: 1,
      limit: this.table_config().limit,
      ...(this.search && { search: this.search }),
      ...(this.selectedGroupId && { group_id: this.selectedGroupId }),
      ...(this.downPaymentFinanced && { downPaymentFinanced: 'true' }),
    };

    const snapshot = this.route.snapshot.queryParams;
    if (snapshot['customerId']) {
      queryParams['customerId'] = snapshot['customerId'];
    }
    if (snapshot['propertyId']) {
      queryParams['propertyId'] = snapshot['propertyId'];
    }

    switch (filter) {
      case 'completed':
        queryParams['status'] = 'completado';
        break;
      case 'pending':
        queryParams['status'] = 'activo';
        break;
      case 'overdue':
        queryParams['hasOverdue'] = 'true';
        break;
      default:
        break;
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams
    });
  }

  getContracts() {
    this.fetchContracts({ append: false, page: this.table_config().page });
  }

  loadMoreMobile(): void {
    if (this.loadingMore() || this.table_config().loading || !this.table_config().hasNext) {
      return;
    }
    this.fetchContracts({ append: true, page: this.mobilePage + 1 });
  }

  private fetchContracts(options: { append: boolean; page: number }): void {
    const requestId = ++this.listRequestId;
    const append = options.append;
    const config = this.table_config();
    const page = isNaN(options.page) ? 1 : options.page;
    const limit = isNaN(config.limit) ? 20 : config.limit;

    if (append) {
      this.loadingMore.set(true);
    } else {
      this.loadingMore.set(false);
      this.table_config.update(c => ({ ...c, loading: true }));
    }

    this.contractService.getContracts({
      ...this.buildApiFilters(),
      page,
      limit,
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (requestId !== this.listRequestId) {
          return;
        }

        let contracts: Contract[] = [];
        let total = 0;
        let hasNext = false;

        if (Array.isArray(res)) {
          contracts = res;
          total = res.length;
          hasNext = false;
        } else if (res?.data) {
          contracts = res.data;
          total = res.pagination?.total ?? res.total ?? res.data.length;
          hasNext = res.pagination?.hasNext ?? (page * limit < total);
        }

        this.mobilePage = page;
        if (append) {
          this.mobileFeed.update((rows) => [...rows, ...contracts]);
        } else {
          this.mobileFeed.set(contracts);
        }

        this.table_config.update(c => ({
          ...c,
          rows: append ? c.rows : contracts,
          totalResults: total,
          hasNext,
          loading: false,
        }));
        this.loadingMore.set(false);
        queueMicrotask(() => this.continueMobileLoadIfVisible());
      },
      error: () => {
        if (requestId !== this.listRequestId) {
          return;
        }
        this.table_config.update(c => ({ ...c, loading: false }));
        this.loadingMore.set(false);
        this.toast.error('No se pudieron cargar los contratos');
      }
    });
  }

  private observeMobileSentinel(ref?: ElementRef<HTMLElement>): void {
    this.mobileObserver?.disconnect();
    this.mobileSentinelEl = ref?.nativeElement;
    if (!this.mobileSentinelEl) {
      return;
    }
    this.mobileObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          this.loadMoreMobile();
        }
      },
      { root: null, rootMargin: '240px', threshold: 0.01 },
    );
    this.mobileObserver.observe(this.mobileSentinelEl);
  }

  private continueMobileLoadIfVisible(): void {
    const el = this.mobileSentinelEl;
    if (!el || this.loadingMore() || this.table_config().loading || !this.table_config().hasNext) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 240) {
      this.loadMoreMobile();
    }
  }

  onPageChange(event: IPaginationEvent) {
    this.table_config.update(c => ({
      ...c,
      page: event.page,
      limit: event.limit
    }));
    this.navigateWithParams({ page: event.page, limit: event.limit });
  }

  onSortChange(event: ISortEvent) {
    this.currentSort = event;
  }

  onRowClick(row: any) {
    const contract = row?.data || row;
    this.viewDetail(contract);
  }

  onSearchChange(searchTerm: string) {
    // app-search emite su valor inicial al arrancar: si no cambió, no se recarga.
    if ((searchTerm ?? '').trim() === (this.search ?? '').trim()) return;
    this.search = searchTerm;
    this.navigateWithParams({ page: 1, search: searchTerm || undefined });
  }

  toggleDownPaymentFinanced(): void {
    this.downPaymentFinanced = !this.downPaymentFinanced;
    this.navigateWithParams({
      page: 1,
      downPaymentFinanced: this.downPaymentFinanced ? 'true' : undefined,
    });
  }

  onGroupSelect(event: { groupId: string | null; groupName: string | null }) {
    this.selectedGroupId = event.groupId;
    this.selectedGroupName = event.groupName;
    this.navigateWithParams({ page: 1, group_id: event.groupId || undefined });
  }

  clearFilters() {
    this.search = '';
    this.downPaymentFinanced = false;
    this.selectedGroupId = null;
    this.selectedGroupName = null;
    this.activeFilter.set(null);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {}
    });
  }

  get activeFilterCount(): number {
    return Number(!!this.search.trim()) + this.sheetFilterCount;
  }

  get sheetFilterCount(): number {
    const query = this.route.snapshot.queryParams;
    return Number(!!this.selectedGroupId)
      + Number(this.downPaymentFinanced)
      + Number(!!query['status'] || query['hasOverdue']);
  }

  get hasActiveFilters(): boolean {
    const query = this.route.snapshot.queryParams;
    return !!(this.search || this.selectedGroupId || this.downPaymentFinanced || query['status'] || query['hasOverdue']);
  }

  onFilterClear(filterType: 'search' | 'status' | 'group' | 'financed' | 'all') {
    if (filterType === 'all') {
      this.clearFilters();
      return;
    }

    if (filterType === 'search') {
      this.search = '';
    }
    if (filterType === 'status') {
      this.activeFilter.set(null);
    }
    if (filterType === 'group') {
      this.selectedGroupId = null;
      this.selectedGroupName = null;
    }
    if (filterType === 'financed') {
      this.downPaymentFinanced = false;
    }

    this.navigateWithParams({
      page: 1,
      search: filterType === 'search' ? undefined : this.search || undefined,
      group_id: filterType === 'group' ? undefined : this.selectedGroupId || undefined,
      status: filterType === 'status' ? undefined : this.route.snapshot.queryParams['status'],
      hasOverdue: filterType === 'status' ? undefined : this.route.snapshot.queryParams['hasOverdue'],
      downPaymentFinanced: filterType === 'financed' ? undefined : (this.downPaymentFinanced ? 'true' : undefined),
    });
  }

  get activeChips(): { type: 'search' | 'status' | 'group' | 'financed'; label: string }[] {
    const chips: { type: 'search' | 'status' | 'group' | 'financed'; label: string }[] = [];
    const query = this.route.snapshot.queryParams;
    if (this.search.trim()) chips.push({ type: 'search', label: `Búsqueda: ${this.search.trim()}` });
    if (query['hasOverdue']) chips.push({ type: 'status', label: 'Estado: Vencidos' });
    else if (query['status']) chips.push({ type: 'status', label: `Estado: ${this.getStatusLabel(query['status'])}` });
    if (this.selectedGroupId) chips.push({ type: 'group', label: `Grupo: ${this.selectedGroupName || 'Seleccionado'}` });
    if (this.downPaymentFinanced) chips.push({ type: 'financed', label: 'Enganche financiado' });
    return chips;
  }

  getActiveStatusFilter(): string | null {
    return this.route.snapshot.queryParams['status'] || null;
  }

  openCreateContractModal() {
    const dialogRef = this.dialog.open(ContractCreateModalComponent, {
      ...CONTRACT_CREATE_DIALOG_CONFIG,
      disableClose: false
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.getContracts();
        this.loadStats();
      }
    });
  }

  viewDetail(contract: Contract) {
    if (!contract || !contract.id) {
      this.interceptorService.openSnackbar({
        type: 'error',
        title: 'Error',
        message: 'No se pudo cargar el contrato. ID no disponible.'
      });
      return;
    }
    this.router.navigate(['/contracts/detail', contract.id]);
  }

  navigateToCustomer(customerId: number) {
    this.router.navigate(['/customers/detail', customerId]);
  }

  navigateToProperty(propertyId: string) {
    this.propertyService.getProperty(propertyId).subscribe({
      next: (property) => {
        this.dialog.open(PropertyEditModalComponent, {
          ...PROPERTY_FORM_DIALOG_CONFIG,
          data: { property }
        });
      },
      error: (error) => {
        console.error('Error loading property:', error);
      }
    });
  }

  getStatusClass(status: string): string {
    const statusMap: Record<string, string> = {
      'activo': 'bg-green-100 text-green-800',
      'completado': 'bg-blue-100 text-blue-800',
      'cancelado': 'bg-red-100 text-red-800',
      'suspendido': 'bg-yellow-100 text-yellow-800'
    };
    return `inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${statusMap[status] || 'bg-gray-100 text-gray-800'}`;
  }

  /** Tono del punto de estado (lp-status) en la tarjeta móvil. */
  getStatusTone(status: string): 'good' | 'warn' | 'neutral' {
    if (status === 'activo') return 'good';
    if (status === 'completado') return 'neutral';
    return 'warn';
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      'activo': 'Activo',
      'completado': 'Completado',
      'cancelado': 'Cancelado',
      'suspendido': 'Suspendido'
    };
    return labels[status] || status;
  }

  overdueSummary(): string {
    const overdue = this.stats().overdue;
    const payments = Number(overdue.payments_count || 0);
    if (!payments) return 'Sin pagos atrasados';
    const kinds: string[] = [];
    if (Number(overdue.down_payment.payments_count || 0) > 0) kinds.push('enganche');
    if (Number(overdue.contract.payments_count || 0) > 0) kinds.push('contrato');
    const label = `${payments} pago${payments === 1 ? '' : 's'}`;
    return kinds.length ? `${label} · ${kinds.join(' y ')}` : label;
  }

  overdueTooltip(): string {
    const overdue = this.stats().overdue;
    return `Enganche ${this.formatCardMoney(overdue.down_payment.value)} (${overdue.down_payment.payments_count})`
      + ` · Contrato ${this.formatCardMoney(overdue.contract.value)} (${overdue.contract.payments_count})`;
  }

  formatCardMoney(value: number): string {
    return formatPolluxMoney(value, this.stats().currency);
  }

  statShare(count: number): number {
    const total = Number(this.stats().total?.count ?? 0);
    if (!total) return 0;
    return Math.round((Number(count || 0) / total) * 100);
  }

  paymentProgress(item: Contract): number {
    const total = Number(item.total_price) || 0;
    if (total <= 0) return 0;
    const paid = Math.max(0, total - Number(item.remaining_balance || 0));
    return Math.min(100, Math.round((paid / total) * 100));
  }

  saleLine(item: Contract): string {
    const badge = contractSaleBadge(item);
    return badge.mark ? `${badge.name} · ${badge.mark}` : badge.name;
  }

  lotLine(item: Contract): string {
    const lot = item.property?.code?.trim();
    const group = this.getCustomerGroupName(item);
    const groupName = group === '—' ? '' : group;
    if (lot && groupName) return `${lot} · ${groupName}`;
    return lot || groupName || 'Sin lote';
  }

  nextKindLabel(item: Contract): string {
    if (this.isNextPaymentDownPayment(item)) {
      return this.isLastDownPayment(item) ? 'Último enganche' : 'Enganche';
    }
    return this.getNextPaymentKind(item) === 'contract' ? 'Contrato' : '';
  }

  getCustomerName(contract: Contract): string {
    if (!contract.customer) return '—';
    return `${contract.customer.name} ${contract.customer.lastname}`;
  }

  getCustomerGroupName(contract: Contract): string {
    return contract.customer?.group?.name ?? '—';
  }

  getNextPaymentKind(item: Contract): NextPaymentKind | null {
    return item.next_payment_kind === 'down_payment' || item.next_payment_kind === 'contract'
      ? item.next_payment_kind
      : null;
  }

  isNextPaymentDownPayment(item: Contract): boolean {
    return this.getNextPaymentKind(item) === 'down_payment';
  }

  isLastDownPayment(item: Contract): boolean {
    return !!item.next_payment_is_last_down_payment;
  }

  getOverdueCount(item: Contract): number {
    return (item.overdue_payments_count || 0) + (item.overdue_down_payment_count || 0);
  }

  getOverdueTooltip(item: Contract): string {
    const contractCount = item.overdue_payments_count || 0;
    const downCount = item.overdue_down_payment_count || 0;
    if (contractCount && downCount) {
      return `${contractCount} de contrato · ${downCount} de enganche`;
    }
    if (downCount) {
      return `${downCount} ${downCount === 1 ? 'pago' : 'pagos'} de enganche vencidos`;
    }
    return `${contractCount} ${contractCount === 1 ? 'pago vencido' : 'pagos vencidos'}`;
  }

  private normalizeStats(stats: ContractStats): ContractStats {
    const overdue = stats?.overdue;
    const contract = overdue?.contract ?? EMPTY_OVERDUE_BUCKET;
    const downPayment = overdue?.down_payment ?? EMPTY_OVERDUE_BUCKET;
    const bucket = (value?: ContractOverdueBucket | null): ContractOverdueBucket => ({
      contracts_count: value?.contracts_count ?? 0,
      payments_count: value?.payments_count ?? 0,
      value: value?.value ?? 0,
    });

    return {
      ...EMPTY_CONTRACT_STATS,
      ...stats,
      overdue: {
        contracts_count: overdue?.contracts_count ?? 0,
        payments_count: overdue?.payments_count ?? 0,
        value: overdue?.value ?? 0,
        contract: bucket(contract),
        down_payment: bucket(downPayment),
      },
    };
  }

  downloadGeneralReport(): void {
    this.contractService.exportToExcel(this.buildApiFilters()).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'contratos.xlsx';
        link.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => {
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: err.error?.message || 'Error al descargar el reporte'
        });
      }
    });
  }

  private buildApiFilters(): ContractListFilters {
    const query = this.route.snapshot.queryParams;
    return {
      ...(this.search && { search: this.search }),
      ...(this.selectedGroupId && { group_id: this.selectedGroupId }),
      ...(query['status'] && { status: query['status'] }),
      ...(query['hasOverdue'] && { hasOverdue: query['hasOverdue'] }),
      ...(query['downPaymentFinanced'] === 'true' && { downPaymentFinanced: 'true' }),
      ...(query['customerId'] && { customerId: query['customerId'] }),
      ...(query['propertyId'] && { propertyId: query['propertyId'] }),
    };
  }

  private buildUrlParams(overrides: Record<string, string | number | undefined> = {}): Record<string, string | number | undefined> {
    const config = this.table_config();
    const query = this.route.snapshot.queryParams;
    const search = 'search' in overrides ? overrides['search'] : this.search || undefined;
    const groupId = 'group_id' in overrides ? overrides['group_id'] : this.selectedGroupId || undefined;
    const status = 'status' in overrides ? overrides['status'] : query['status'];
    const hasOverdue = 'hasOverdue' in overrides ? overrides['hasOverdue'] : query['hasOverdue'];
    const downPaymentFinanced = 'downPaymentFinanced' in overrides
      ? overrides['downPaymentFinanced']
      : (query['downPaymentFinanced'] === 'true' ? 'true' : undefined);
    const customerId = 'customerId' in overrides ? overrides['customerId'] : query['customerId'];
    const propertyId = 'propertyId' in overrides ? overrides['propertyId'] : query['propertyId'];

    return {
      page: overrides['page'] ?? config.page ?? 1,
      limit: overrides['limit'] ?? config.limit ?? 20,
      ...(search && { search }),
      ...(groupId && { group_id: groupId }),
      ...(status && { status }),
      ...(hasOverdue && { hasOverdue }),
      ...(downPaymentFinanced && { downPaymentFinanced }),
      ...(customerId && { customerId }),
      ...(propertyId && { propertyId }),
    };
  }

  private navigateWithParams(overrides: Record<string, string | number | undefined> = {}): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.buildUrlParams(overrides),
    });
  }
}
