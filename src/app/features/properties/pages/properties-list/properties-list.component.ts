import { AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { PropertyService } from '../../services/property.service';
import {
  Property,
  PropertyListFilters,
  PropertyStatus,
  PropertyStats,
  EMPTY_PROPERTY_STATS,
  displayCadastralKey,
} from '../../models/property.model';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { PropertyEditModalComponent } from '../../components/property-edit-modal/property-edit-modal.component';
import { PROPERTY_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { PropertyStatusDropdownComponent } from '../../components/property-status-dropdown/property-status-dropdown.component';
import { PropertyBlockDropdownComponent } from '../../components/property-block-dropdown/property-block-dropdown.component';
import { ChevronRight, Map as MapIcon, Plus, Upload, X, LucideAngularModule } from 'lucide-angular';
import { RouterLink } from '@angular/router';
import { PropertyImportModalComponent } from '../../components/property-import-modal/property-import-modal.component';
import { CustomerGroupDropdownComponent } from '../../../customers/components/customer-group-dropdown/customer-group-dropdown.component';
import { CustomerGroupFetchService } from '../../../customers/services/customer-group-fetch.service';
import { ToastService } from '../../../../core/services/toast.service';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { MobileFilterSheetComponent } from '../../../../core/components/mobile-filter-sheet/mobile-filter-sheet.component';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  formatPolluxAmount,
  formatPolluxMoney,
  resolvePolluxCurrency,
} from '../../../../core/utils/pollux-money.util';

@Component({
  selector: 'app-properties-list',
  standalone: true,
  imports: [
    RouterLink,
    CommonModule,
    DatatableWrapperComponent,
    EmptyStageComponent,
    SearchComponent,
    PropertyStatusDropdownComponent,
    PropertyBlockDropdownComponent,
    LucideAngularModule,
    CustomerGroupDropdownComponent,
    MobileFilterSheetComponent,
  ],
  templateUrl: './properties-list.component.html',
  styleUrl: './properties-list.component.scss'
})
export class PropertiesListComponent implements AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;
  @ViewChild('mobileSentinel') set mobileSentinel(ref: ElementRef<HTMLElement> | undefined) {
    this.observeMobileSentinel(ref);
  }

  /** Optional columns, dropped in this order when the table runs out of room. */
  private static readonly COLLAPSE_ORDER = ['cadastral_key', 'group', 'block', 'total_area'];

  private static readonly ALL_COLUMNS = [
    { name: 'Código', prop: 'code', sortable: true, canAutoResize: true, width: 105 },
    { name: 'Manzana', prop: 'block', sortable: true, canAutoResize: true, width: 85 },
    { name: 'Clave catastral', prop: 'cadastral_key', sortable: false, canAutoResize: true, width: 140 },
    { name: 'Nombre', prop: 'name', sortable: true, canAutoResize: true, width: 175 },
    { name: 'Grupo', prop: 'group', sortable: false, canAutoResize: true, width: 120 },
    { name: 'Cliente', prop: 'contracts', sortable: false, canAutoResize: true, width: 165 },
    { name: 'Área', prop: 'total_area', sortable: true, canAutoResize: true, width: 95 },
    { name: 'Precio', prop: 'total_price', sortable: true, canAutoResize: true, width: 135 },
    { name: 'Estado', prop: 'status', sortable: true, canAutoResize: true, width: 105 },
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
    const widthOf = () => PropertiesListComponent.ALL_COLUMNS
      .filter((column) => !hidden.has(column.prop))
      .reduce((sum, column) => sum + column.width, 0) * PropertiesListComponent.RENDER_SLACK;
    for (const prop of PropertiesListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: PropertiesListComponent.ALL_COLUMNS.filter((column) => !hidden.has(column.prop)),
    }));
  }

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: PropertiesListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: true,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron lotes' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly ChevronRight = ChevronRight;
  readonly Plus = Plus;
  readonly MapIcon = MapIcon;
  readonly X = X;
  Upload = Upload;
  readonly skeletonSlots = [0, 1, 2, 3];
  readonly Math = Math;
  readonly displayCadastralKey = displayCadastralKey;
  readonly cardSkeletonSlots = [0, 1, 2, 3, 4];
  readonly mobileFeed = signal<Property[]>([]);
  readonly loadingMore = signal(false);
  search = '';
  selectedGroupId: string | null = null;
  selectedGroupName: string | null = null;
  selectedStatus: PropertyStatus | null = null;
  selectedBlock: string | null = null;
  readonly blocks = signal<string[]>([]);
  currentSort: ISortEvent | null = null;
  stats = signal<PropertyStats>(EMPTY_PROPERTY_STATS);
  statsLoading = signal(true);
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
    private propertyService: PropertyService,
    private dialog: MatDialog,
    private toast: ToastService,
    private customerGroupFetch: CustomerGroupFetchService
  ) {
    this.customerGroupFetch.fetchGroups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (groups) => {
        if (this.selectedGroupId) {
          this.selectedGroupName =
            groups.find((group) => group.id === this.selectedGroupId)?.name ?? null;
        }
      },
      error: () => undefined,
    });

    this.loadBlocks();

    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe((query) => {
      const queryString = JSON.stringify(query);
      
      if (queryString === this.lastQueryParams) {
        return;
      }
      this.lastQueryParams = queryString;

      this.search = query?.search ?? '';
      this.selectedStatus = query?.status ?? null;
      const block = typeof query?.block === 'string' ? query.block.trim() : '';
      this.selectedBlock = block || null;
      this.selectedGroupId = query?.group_id ?? query?.customer_group_id ?? null;
      if (!this.selectedGroupId) {
        this.selectedGroupName = null;
      } else {
        this.selectedGroupName =
          this.customerGroupFetch.getCachedGroups().find((group) => group.id === this.selectedGroupId)?.name
          ?? this.selectedGroupName;
      }
      const page = query?.page ? Number(query.page) : 1;
      const limit = query?.limit ? Number(query.limit) : 20;

      this.table_config.update(c => ({
        ...c,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 20 : limit,
      }));

      const filters = this.buildApiFilters();
      const filterKey = JSON.stringify(filters);
      const reloadStats = filterKey !== this.lastFilterKey;
      this.lastFilterKey = filterKey;

      this.getProperties();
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

  getProperties() {
    this.fetchProperties({ append: false, page: this.table_config().page });
  }

  loadMoreMobile(): void {
    if (this.loadingMore() || this.table_config().loading || !this.table_config().hasNext) {
      return;
    }
    this.fetchProperties({ append: true, page: this.mobilePage + 1 });
  }

  private fetchProperties(options: { append: boolean; page: number }): void {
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

    const data: PropertyListFilters = {
      page,
      limit,
      ...this.buildApiFilters(),
      ...(this.currentSort && this.currentSort.direction && {
        sort: this.currentSort.column.prop,
        order: this.currentSort.direction
      })
    };

    this.propertyService.getProperties(data).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (requestId !== this.listRequestId) {
          return;
        }
        const properties = Array.isArray(res) ? res : (res?.data ?? []);
        const total = Array.isArray(res) ? res.length : (res?.total ?? 0);
        const hasNext = res?.hasNext ?? (page * limit < total);

        this.mobilePage = page;
        if (append) {
          this.mobileFeed.update((rows) => [...rows, ...properties]);
        } else {
          this.mobileFeed.set(properties);
        }

        this.table_config.update(c => ({
          ...c,
          rows: append ? c.rows : properties,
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
        this.toast.error('No se pudieron cargar los lotes');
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

  loadStats() {
    const requestId = ++this.statsRequestId;
    this.statsLoading.set(true);
    this.propertyService.getPropertyStats(this.buildApiFilters()).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (stats) => {
        if (requestId !== this.statsRequestId) {
          return;
        }
        this.stats.set(stats);
        this.statsLoading.set(false);
      },
      error: (error) => {
        if (requestId !== this.statsRequestId) {
          return;
        }
        this.stats.set(EMPTY_PROPERTY_STATS);
        this.statsLoading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron cargar las estadísticas de lotes'));
      }
    });
  }

  onPageChange(event: IPaginationEvent) {
    this.navigateWithParams({ page: event.page, limit: event.limit });
  }

  onSortChange(event: ISortEvent) {
    this.currentSort = event;
    const alreadyFirstPage = (this.table_config().page ?? 1) === 1;
    this.table_config.update(c => ({ ...c, page: 1 }));
    this.navigateWithParams({ page: 1 });
    if (alreadyFirstPage) {
      this.getProperties();
    }
  }

  onRowClick(event: any) {
    const row = event?.data || event;
    this.editProperty(row);
  }

  onSearchChange(searchTerm: string) {
    this.search = searchTerm;
    this.navigateWithParams({ page: 1, search: searchTerm || undefined });
  }

  onGroupSelect(event: { groupId: string | null; groupName: string | null }) {
    this.selectedGroupId = event.groupId;
    this.selectedGroupName = event.groupName;
    this.navigateWithParams({ page: 1, group_id: event.groupId || undefined });
  }

  onStatusSelect(event: { status: PropertyStatus | null }) {
    this.selectedStatus = event.status;
    this.navigateWithParams({ page: 1, status: event.status || undefined });
  }

  onBlockSelect(event: { block: string | null }) {
    this.selectedBlock = event.block;
    this.navigateWithParams({ page: 1, block: event.block || undefined });
  }

  get hasActiveFilters(): boolean {
    return !!(this.search || this.selectedGroupId || this.selectedStatus || this.selectedBlock);
  }

  get activeChips(): { type: 'search' | 'status' | 'group' | 'block'; label: string }[] {
    const chips: { type: 'search' | 'status' | 'group' | 'block'; label: string }[] = [];
    if (this.search.trim()) chips.push({ type: 'search', label: `Búsqueda: ${this.search.trim()}` });
    if (this.selectedStatus) chips.push({ type: 'status', label: `Estado: ${this.getStatusLabel(this.selectedStatus)}` });
    if (this.selectedGroupId) chips.push({ type: 'group', label: `Grupo: ${this.selectedGroupName || 'Seleccionado'}` });
    if (this.selectedBlock) chips.push({ type: 'block', label: `Manzana: ${this.selectedBlock}` });
    return chips;
  }

  applyStatusFilter(status: PropertyStatus | null): void {
    this.onStatusSelect({ status });
  }

  get sheetFilterCount(): number {
    return Number(!!this.selectedGroupId) + Number(!!this.selectedStatus) + Number(!!this.selectedBlock);
  }

  clearAllFilters(): void {
    this.selectedGroupId = null;
    this.selectedGroupName = null;
    this.selectedStatus = null;
    this.selectedBlock = null;
    this.search = '';
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {}
    });
  }

  onFilterClear(type: 'status' | 'group' | 'block' | 'search' | 'all'): void {
    if (type === 'all') {
      this.clearAllFilters();
      return;
    }
    if (type === 'search') {
      this.onSearchChange('');
      return;
    }
    if (type === 'group') {
      this.onGroupSelect({ groupId: null, groupName: null });
      return;
    }
    if (type === 'status') {
      this.onStatusSelect({ status: null });
      return;
    }
    if (type === 'block') {
      this.onBlockSelect({ block: null });
    }
  }

  importProperties() {
    this.dialog.open(PropertyImportModalComponent, {
      width: '560px',
      maxWidth: '95vw',
      autoFocus: false,
    }).afterClosed().subscribe((created) => {
      if (created) {
        this.loadBlocks();
        this.getProperties();
        this.loadStats();
      }
    });
  }

  createProperty() {
    this.dialog.open(PropertyEditModalComponent, {
      ...PROPERTY_FORM_DIALOG_CONFIG,
      data: { property: null }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.loadBlocks();
        this.getProperties();
        this.loadStats();
      }
    });
  }

  editProperty(property: Property) {
    this.dialog.open(PropertyEditModalComponent, {
      ...PROPERTY_FORM_DIALOG_CONFIG,
      data: { property },
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.loadBlocks();
        this.getProperties();
        this.loadStats();
      }
    });
  }

  formatArea(property: Property): string {
    const unit = property.measurement_unit?.symbol || 'm²';
    const area = property.total_area ?? '—';
    return `${area} ${unit}`;
  }

  formatPrice(property: Property): string {
    return formatPolluxAmount(property.total_price);
  }

  resolveCurrency(property: Property): string {
    return resolvePolluxCurrency(property.currency);
  }

  /** Muted second line under the lot name: folds in the block / cadastral key when their columns are hidden. */
  nameSubLine(property: Property): string {
    const parts: string[] = [];
    if (!this.showColumn('block') && property.block) parts.push(`Manzana ${property.block}`);
    const key = displayCadastralKey(property.cadastral_key);
    if (!this.showColumn('cadastral_key') && key !== '—') parts.push(key);
    return parts.join(' · ');
  }

  formatCount(value: number | undefined): string {
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(Number(value) || 0);
  }

  formatCardMoney(value: number | undefined): string {
    return formatPolluxMoney(Number.isFinite(value) ? Number(value) : 0, this.stats().currency);
  }

  formatCardArea(value: number | undefined): string {
    const area = Number.isFinite(value) ? Number(value) : 0;
    return `${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(area)} m²`;
  }

  soldReservedSummary(): string {
    const sold = this.stats().sold?.count ?? 0;
    const reserved = this.stats().reserved?.count ?? 0;
    return `${this.formatCount(sold)} vendidos · ${this.formatCount(reserved)} reservados`;
  }

  /** Tono del punto de estado (lp-status) en la tarjeta móvil. */
  getStatusTone(status: string): 'good' | 'warn' | 'info' | 'neutral' | 'bad' {
    const tones: Record<string, 'good' | 'warn' | 'info' | 'neutral' | 'bad'> = {
      disponible: 'good',
      reservado: 'warn',
      vendido: 'info',
      cancelado: 'bad',
    };
    return tones[status] || 'neutral';
  }

  /** Línea gris de la tarjeta móvil: manzana · grupo · área · clave catastral. */
  lotMetaLine(item: Property): string {
    const parts: string[] = [];
    parts.push(item.block ? `Manzana ${item.block}` : 'Sin manzana');
    const group = this.getGroupName(item);
    if (group !== '—') parts.push(group);
    parts.push(this.formatArea(item));
    const key = this.displayCadastralKey(item.cadastral_key);
    if (key !== '—') parts.push(key);
    return parts.join(' · ');
  }

  viewDetail(row: Property) {
    this.router.navigate(['/properties/detail', row.id]);
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      disponible: 'Disponible',
      vendido: 'Vendido',
      reservado: 'Reservado',
      cancelado: 'Cancelado',
    };
    return labels[status] || status;
  }

  getOwnerName(property: Property): string {
    const owner = this.getOwner(property);
    if (!owner) return '—';

    if (owner.fullName?.trim()) {
      return owner.fullName.trim();
    }
    const firstLastname = owner.lastname?.split(' ')[0] || '';
    return `${owner.name} ${firstLastname}`.trim();
  }

  getGroupName(property: Property): string {
    return property.group?.name ?? '—';
  }

  hasOwner(property: Property): boolean {
    return !!this.getOwner(property);
  }

  navigateToCustomer(property: Property): void {
    const customerId = this.getOwner(property)?.id;
    if (customerId) {
      this.router.navigate(['/customers/detail', customerId]);
    }
  }

  private getOwner(property: Property) {
    return property.customer ?? property.contracts?.[0]?.customer ?? null;
  }

  private buildApiFilters(): PropertyListFilters {
    return {
      ...(this.search && { search: this.search }),
      ...(this.selectedGroupId && { group_id: this.selectedGroupId }),
      ...(this.selectedStatus && { status: this.selectedStatus }),
      ...(this.selectedBlock && { block: this.selectedBlock }),
    };
  }

  private loadBlocks(): void {
    this.propertyService.getPropertyBlocks().pipe(takeUntil(this.destroy$)).subscribe({
      next: (blocks) => this.blocks.set(blocks),
      error: () => this.blocks.set([]),
    });
  }

  private navigateWithParams(overrides: Record<string, string | number | undefined> = {}): void {
    const config = this.table_config();
    const search = 'search' in overrides ? overrides['search'] : this.search || undefined;
    const groupId = 'group_id' in overrides ? overrides['group_id'] : this.selectedGroupId || undefined;
    const status = 'status' in overrides ? overrides['status'] : this.selectedStatus || undefined;
    const block = 'block' in overrides ? overrides['block'] : this.selectedBlock || undefined;

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: overrides['page'] ?? config.page ?? 1,
        limit: overrides['limit'] ?? config.limit ?? 20,
        ...(search && { search }),
        ...(groupId && { group_id: groupId }),
        ...(status && { status }),
        ...(block && { block }),
      },
    });
  }
}
