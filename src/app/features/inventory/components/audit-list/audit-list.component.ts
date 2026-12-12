import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ArrowLeft, ArrowRightLeft, ChevronRight, Plus, Search, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import { InventoryAuditService } from '../../services/inventory-audit.service';
import { InventoryService } from '../../services/inventory.service';
import { InventoryAudit, InventoryAuditFilters, InventoryAuditStatus } from '../../models/inventory-audit.model';
import { InventoryLocationFiscal } from '../../models/inventory-location.model';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { AuthService } from '../../../../core/services/auth.service';
import { PERMISSIONS } from '../../../../core/config/permissions.config';
import { ToastService } from '../../../../core/services/toast.service';
import { fiscalOptionLabel } from '../../utils/transfer-location.util';
import { auditProductLabel, auditStatusLabel, auditUserName, parseAuditQty } from '../../utils/inventory-audit.util';
import { CreateAuditDialogComponent } from '../create-audit-dialog/create-audit-dialog.component';
import { AuditDetailDialogComponent } from '../audit-detail-dialog/audit-detail-dialog.component';
import { AUDIT_DETAIL_DIALOG_OPTIONS, CREATE_AUDIT_DIALOG_OPTIONS } from '../../config/audit-dialog.config';

type StatusTone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

/** Tono del punto de estado (`.lp-status[data-tone]`). */
const STATUS_TONE: Record<InventoryAuditStatus, StatusTone> = {
  draft: 'info',
  submitted: 'warn',
  posted: 'good',
  cancelled: 'neutral',
};

/** Nota corta de cada estado en la tira de stats. */
const STATUS_NOTE: Record<InventoryAuditStatus, string> = {
  draft: 'Conteo en curso',
  submitted: 'Esperan autorización',
  posted: 'Existencia corregida',
  cancelled: 'Sin efecto',
};

/**
 * Auditorías de inventario sobre la estructura base de vistas
 * (src/app/core/docs/UI_LIST_PAGE_STANDARD.md).
 */
@Component({
  selector: 'app-audit-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    DatatableWrapperComponent,
    RemoveTrailingZerosPipe,
    LucideAngularModule,
    FilterClearButtonComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    EmptyStageComponent,
  ],
  templateUrl: './audit-list.component.html',
  styleUrl: './audit-list.component.scss',
})
export class AuditListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate!: TemplateRef<unknown>;

  readonly ArrowLeft = ArrowLeft;
  readonly ArrowRightLeft = ArrowRightLeft;
  readonly ChevronRight = ChevronRight;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly X = X;
  readonly Math = Math;
  readonly statuses: InventoryAuditStatus[] = ['draft', 'submitted', 'posted', 'cancelled'];
  readonly cardSkeletonSlots = [1, 2, 3, 4];

  /** Columnas opcionales; se ocultan en este orden cuando la tabla no cabe y su dato pasa a otra celda. */
  private static readonly COLLAPSE_ORDER = ['authorized', 'scope', 'created'];

  private static readonly ALL_COLUMNS = [
    { name: 'Folio', prop: 'folio', sortable: false, canAutoResize: true, width: 110 },
    { name: 'Almacén', prop: 'warehouse', sortable: false, canAutoResize: true, width: 220 },
    { name: 'Alcance', prop: 'scope', sortable: false, canAutoResize: true, width: 170 },
    { name: 'Estado', prop: 'status', sortable: false, canAutoResize: true, width: 115 },
    { name: 'Avance', prop: 'progress', sortable: false, canAutoResize: true, width: 105 },
    { name: 'Diferencias', prop: 'variance', sortable: false, canAutoResize: true, width: 115 },
    { name: 'Creada', prop: 'created', sortable: false, canAutoResize: true, width: 150 },
    { name: 'Autorizada', prop: 'authorized', sortable: false, canAutoResize: true, width: 150 },
    { name: '', prop: 'go', sortable: false, canAutoResize: false, width: 32 },
  ];

  /** Las celdas salen más anchas que el ancho configurado (padding, etiquetas). */
  private static readonly RENDER_SLACK = 1.12;

  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  searchTerm = signal('');
  /** Búsqueda aplicada (la que viaja al API y sale en los chips). */
  appliedSearch = signal('');
  fiscalId = signal('');
  branchId = signal('');
  warehouseId = signal('');
  status = signal<InventoryAuditStatus | ''>('');
  createdFrom = signal('');
  createdTo = signal('');

  locations = signal<InventoryLocationFiscal[]>([]);
  loading = signal(true);

  branches = computed(() => this.locations().find((fiscal) => fiscal.id === this.fiscalId())?.branches ?? []);
  warehouses = computed(() => this.branches().find((branch) => branch.id === this.branchId())?.warehouses ?? []);

  private paginationState = signal({ page: 1, limit: 20 });

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [...AuditListComponent.ALL_COLUMNS],
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin auditorías', subtitle: 'No se encontraron auditorías de inventario' },
    columnMode: 'force',
    reorderable: false,
  });

  rows = computed(() => (this.table_config().rows ?? []) as InventoryAudit[]);

  /**
   * Tira de estados: filtra por estado. El API no da conteos por estado, así que
   * solo la celda activa muestra el total del resultado (sin llamadas extra).
   */
  statItems = computed<StatStripItem[]>(() => {
    const active = this.status() || null;
    const total = this.loading() ? null : this.table_config().totalResults ?? 0;
    const all: StatStripItem = {
      key: null,
      label: 'Todas',
      count: active === null ? total : null,
      meta: 'Cualquier estado',
    };
    return [
      all,
      ...this.statuses.map<StatStripItem>((status) => ({
        key: status,
        label: auditStatusLabel(status),
        count: active === status ? total : null,
        meta: STATUS_NOTE[status],
        tone: status === 'posted' ? 'good' : 'default',
      })),
    ];
  });

  activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const search = this.appliedSearch().trim();
    if (search) chips.push({ key: 'search', label: `"${search}"` });
    const fiscal = this.locations().find((item) => item.id === this.fiscalId());
    if (fiscal) chips.push({ key: 'fiscal', label: fiscalOptionLabel(fiscal) });
    const branch = this.branches().find((item) => item.id === this.branchId());
    if (branch) chips.push({ key: 'branch', label: `Sucursal: ${branch.name}` });
    const warehouse = this.warehouses().find((item) => item.id === this.warehouseId());
    if (warehouse) chips.push({ key: 'warehouse', label: `Almacén: ${warehouse.name}` });
    const status = this.status();
    if (status) chips.push({ key: 'status', label: `Estado: ${auditStatusLabel(status)}` });
    if (this.createdFrom()) chips.push({ key: 'from', label: `Desde ${this.formatCalendarDate(this.createdFrom())}` });
    if (this.createdTo()) chips.push({ key: 'to', label: `Hasta ${this.formatCalendarDate(this.createdTo())}` });
    return chips;
  });

  hasActiveFilters = computed(() => this.activeChips().length > 0 || !!this.searchTerm().trim());

  constructor(
    private auditService: InventoryAuditService,
    private inventoryService: InventoryService,
    private dialog: MatDialog,
    private authService: AuthService,
    private toast: ToastService,
    private host: ElementRef<HTMLElement>
  ) {}

  get canCount(): boolean {
    return this.authService.hasAdminRole() || this.authService.hasPermission(PERMISSIONS.inventory.count);
  }

  ngOnInit(): void {
    this.inventoryService.getLocations().subscribe({
      next: (locations) => this.locations.set(locations),
    });
    this.loadAudits();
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

  loadAudits(): void {
    this.loading.set(true);
    this.table_config.update((config) => ({ ...config, loading: true }));
    const { page, limit } = this.paginationState();
    const fiscal = this.fiscalId() || undefined;
    const branch = fiscal ? this.branchId() || undefined : undefined;
    const warehouse = branch ? this.warehouseId() || undefined : undefined;

    const filters: InventoryAuditFilters = {
      search: this.appliedSearch().trim() || undefined,
      status: this.status() || undefined,
      fiscal_configuration_id: fiscal,
      billing_branch_id: branch,
      warehouse_id: warehouse,
      created_from: this.createdFrom() || undefined,
      created_to: this.createdTo() || undefined,
    };

    this.auditService.getAudits(filters, { page, limit }).subscribe({
      next: (response) => {
        this.table_config.update((config) => ({
          ...config,
          rows: response.data || [],
          totalResults: response.total || 0,
          page,
          limit,
          hasNext: page < (response.totalPages || 1),
          loading: false,
        }));
        this.loading.set(false);
      },
      error: (err) => {
        this.table_config.update((config) => ({ ...config, loading: false }));
        this.loading.set(false);
        this.toast.error(err?.message || 'No se pudieron cargar las auditorías');
      },
    });
  }

  private reloadFromFirstPage(): void {
    this.paginationState.update((state) => ({ ...state, page: 1 }));
    this.loadAudits();
  }

  onSearch(): void {
    this.appliedSearch.set(this.searchTerm().trim());
    this.reloadFromFirstPage();
  }

  clearSearch(): void {
    this.searchTerm.set('');
    if (!this.appliedSearch()) return;
    this.appliedSearch.set('');
    this.reloadFromFirstPage();
  }

  onFiscalChange(id: string): void {
    this.fiscalId.set(id);
    this.branchId.set('');
    this.warehouseId.set('');
    this.reloadFromFirstPage();
  }

  onBranchChange(id: string): void {
    this.branchId.set(id);
    this.warehouseId.set('');
    this.reloadFromFirstPage();
  }

  onWarehouseChange(id: string): void {
    this.warehouseId.set(id);
    this.reloadFromFirstPage();
  }

  onDateChange(field: 'from' | 'to', value: string): void {
    (field === 'from' ? this.createdFrom : this.createdTo).set(value || '');
    this.reloadFromFirstPage();
  }

  /** Clic en la tira de estados; repetir el clic sobre el activo lo quita. */
  onStatSelect(key: string | null): void {
    const next = (key === (this.status() || null) ? '' : key ?? '') as InventoryAuditStatus | '';
    if (next === this.status()) return;
    this.status.set(next);
    this.reloadFromFirstPage();
  }

  removeChip(key: string): void {
    switch (key) {
      case 'search':
        this.searchTerm.set('');
        this.appliedSearch.set('');
        break;
      case 'fiscal':
        this.fiscalId.set('');
        this.branchId.set('');
        this.warehouseId.set('');
        break;
      case 'branch':
        this.branchId.set('');
        this.warehouseId.set('');
        break;
      case 'warehouse':
        this.warehouseId.set('');
        break;
      case 'status':
        this.status.set('');
        break;
      case 'from':
        this.createdFrom.set('');
        break;
      case 'to':
        this.createdTo.set('');
        break;
    }
    this.reloadFromFirstPage();
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.appliedSearch.set('');
    this.fiscalId.set('');
    this.branchId.set('');
    this.warehouseId.set('');
    this.status.set('');
    this.createdFrom.set('');
    this.createdTo.set('');
    this.reloadFromFirstPage();
  }

  onPageChange(event: IPaginationEvent): void {
    this.paginationState.set({ page: event.page, limit: event.limit });
    this.loadAudits();
  }

  openCreate(): void {
    this.dialog
      .open(CreateAuditDialogComponent, {
        ...CREATE_AUDIT_DIALOG_OPTIONS,
        data: {
          warehouse_id: this.warehouseId() || undefined,
          fiscal_configuration_id: this.fiscalId() || undefined,
          billing_branch_id: this.branchId() || undefined,
        },
      })
      .afterClosed()
      .subscribe((created) => {
        if (created) this.loadAudits();
      });
  }

  openDetail(audit: InventoryAudit, event?: Event): void {
    event?.stopPropagation();
    this.dialog
      .open(AuditDetailDialogComponent, {
        ...AUDIT_DETAIL_DIALOG_OPTIONS,
        data: { auditId: audit.id },
      })
      .afterClosed()
      .subscribe(() => this.loadAudits());
  }

  fiscalLabel(fiscal: InventoryLocationFiscal): string {
    return fiscalOptionLabel(fiscal);
  }

  productLabel(audit: InventoryAudit): string {
    return auditProductLabel(audit);
  }

  statusLabel(status: InventoryAuditStatus): string {
    return auditStatusLabel(status);
  }

  statusTone(status: InventoryAuditStatus): StatusTone {
    return STATUS_TONE[status] ?? 'neutral';
  }

  userName(audit: InventoryAudit, field: 'created_by_user' | 'authorized_by_user'): string {
    return auditUserName(audit[field]);
  }

  warehouseName(audit: InventoryAudit): string {
    const wh = audit.warehouse;
    const name = wh?.name?.trim() || '—';
    const code = wh?.code?.trim() ?? '';
    // Algunos almacenes traen un id interno (UUID) como código: no se muestra.
    const usable = code && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code);
    return usable ? `${name} · ${code}` : name;
  }

  /** Sucursal · razón social, debajo del almacén. */
  warehouseContext(audit: InventoryAudit): string {
    const wh = audit.warehouse;
    return [wh?.billing_branch_name || wh?.billing_branch_code, wh?.fiscal_razon_social]
      .map((value) => value?.trim())
      .filter(Boolean)
      .join(' · ');
  }

  /** Línea gris de la tarjeta móvil: fecha · sucursal/razón social · producto. */
  cardMeta(audit: InventoryAudit): string {
    return [this.formatDate(audit.created_at), this.warehouseContext(audit), this.productLabel(audit)]
      .filter(Boolean)
      .join(' · ');
  }

  countedLabel(audit: InventoryAudit): string {
    const totals = audit.totals;
    if (!totals) return '—';
    return `${totals.counted_lines} / ${totals.total_lines}`;
  }

  /** Porcentaje contado (0–100) para la barra de avance. */
  progressPercent(audit: InventoryAudit): number {
    const totals = audit.totals;
    if (!totals?.total_lines) return 0;
    return Math.min(100, Math.round((totals.counted_lines / totals.total_lines) * 100));
  }

  varianceValue(audit: InventoryAudit): number | null {
    return parseAuditQty(audit.totals?.total_variance);
  }

  varianceTone(audit: InventoryAudit): 'pos' | 'neg' | 'zero' {
    const value = this.varianceValue(audit);
    if (!value) return 'zero';
    return value > 0 ? 'pos' : 'neg';
  }

  linesWithVariance(audit: InventoryAudit): number {
    return audit.totals?.lines_with_variance ?? 0;
  }

  formatDate(value?: string | null): string {
    return formatCompactBusinessDate(value);
  }

  /** Fecha de calendario (AAAA-MM-DD) del filtro; a mediodía para que no cambie de día por zona horaria. */
  private formatCalendarDate(value: string): string {
    return formatCompactBusinessDate(`${value}T12:00:00`);
  }

  private fitColumns(available: number): void {
    if (!available) return;
    const columns = AuditListComponent.ALL_COLUMNS;
    const hidden = new Set<string>();
    const widthOf = () =>
      columns.filter((column) => !hidden.has(column.prop)).reduce((sum, column) => sum + column.width, 0) *
      AuditListComponent.RENDER_SLACK;
    for (const prop of AuditListComponent.COLLAPSE_ORDER) {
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
}
