import { Component, OnInit, TemplateRef, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ArrowLeft, BarChart3, ChevronRight, ClipboardCheck, Plus, Search, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import { InventoryAdjustmentService } from '../../services/inventory-adjustment.service';
import { InventoryService } from '../../services/inventory.service';
import {
  ADJUSTMENT_STATUS_LABELS,
  AdjustmentMonthSummary,
  InventoryAdjustment,
  InventoryAdjustmentFilters,
  InventoryAdjustmentStatus,
} from '../../models/inventory-adjustment.model';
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
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { INVENTORY_ADJUSTMENT_PERMISSIONS } from '../../config/permissions.config';
import { ADJUSTMENT_DIALOG_OPTIONS } from '../../config/adjustment-dialog.config';
import { fiscalOptionLabel } from '../../utils/transfer-location.util';
import { adjustmentMoney, adjustmentStatusTone } from '../../utils/inventory-adjustment.util';
import { AdjustmentDialogComponent } from '../adjustment-dialog/adjustment-dialog.component';

const STATUS_NOTE: Record<InventoryAdjustmentStatus, string> = {
  draft: 'En captura',
  submitted: 'Esperan autorización',
  posted: 'Existencia aplicada',
  cancelled: 'Sin efecto',
};

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * Ajustes de inventario (entrada manual y reclasificación) sobre la estructura base de vistas
 * (src/app/core/docs/UI_LIST_PAGE_STANDARD.md). Estilos compartidos con Auditorías.
 */
@Component({
  selector: 'app-adjustment-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    DatatableWrapperComponent,
    LucideAngularModule,
    FilterClearButtonComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    EmptyStageComponent,
  ],
  templateUrl: './adjustment-list.component.html',
  styleUrls: ['../audit-list/audit-list.component.scss', './adjustment-list.component.scss'],
})
export class AdjustmentListComponent implements OnInit {
  @ViewChild('tableTemplate') tableTemplate!: TemplateRef<unknown>;

  readonly ArrowLeft = ArrowLeft;
  readonly BarChart3 = BarChart3;
  readonly ChevronRight = ChevronRight;
  readonly ClipboardCheck = ClipboardCheck;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly X = X;
  readonly Math = Math;
  readonly statuses: InventoryAdjustmentStatus[] = ['draft', 'submitted', 'posted', 'cancelled'];
  readonly cardSkeletonSlots = [1, 2, 3, 4];

  searchTerm = signal('');
  appliedSearch = signal('');
  fiscalId = signal('');
  branchId = signal('');
  warehouseId = signal('');
  status = signal<InventoryAdjustmentStatus | ''>('');
  createdFrom = signal('');
  createdTo = signal('');
  locations = signal<InventoryLocationFiscal[]>([]);
  loading = signal(true);

  showSummary = signal(false);
  summary = signal<AdjustmentMonthSummary[]>([]);
  loadingSummary = signal(false);

  branches = computed(() => this.locations().find((fiscal) => fiscal.id === this.fiscalId())?.branches ?? []);
  warehouses = computed(() => this.branches().find((branch) => branch.id === this.branchId())?.warehouses ?? []);

  private paginationState = signal({ page: 1, limit: 20 });

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Folio', prop: 'folio', sortable: false, canAutoResize: true, width: 110 },
      { name: 'Almacén', prop: 'warehouse', sortable: false, canAutoResize: true, width: 210 },
      { name: 'Productos', prop: 'products', sortable: false, canAutoResize: true, width: 230 },
      { name: 'Renglones', prop: 'lines', sortable: false, canAutoResize: true, width: 110 },
      { name: 'Valor', prop: 'value', sortable: false, canAutoResize: true, width: 110 },
      { name: 'Estado', prop: 'status', sortable: false, canAutoResize: true, width: 125 },
      { name: 'Creado', prop: 'created', sortable: false, canAutoResize: true, width: 150 },
      { name: '', prop: 'go', sortable: false, canAutoResize: false, width: 32 },
    ],
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin ajustes', subtitle: 'No hay entradas manuales ni reclasificaciones' },
    columnMode: 'force',
    reorderable: false,
  });

  rows = computed(() => (this.table_config().rows ?? []) as InventoryAdjustment[]);

  statItems = computed<StatStripItem[]>(() => {
    const active = this.status() || null;
    const total = this.loading() ? null : this.table_config().totalResults ?? 0;
    return [
      { key: null, label: 'Todos', count: active === null ? total : null, meta: 'Cualquier estado' },
      ...this.statuses.map<StatStripItem>((status) => ({
        key: status,
        label: ADJUSTMENT_STATUS_LABELS[status],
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
    if (status) chips.push({ key: 'status', label: `Estado: ${ADJUSTMENT_STATUS_LABELS[status]}` });
    if (this.createdFrom()) chips.push({ key: 'from', label: `Desde ${this.calendarDate(this.createdFrom())}` });
    if (this.createdTo()) chips.push({ key: 'to', label: `Hasta ${this.calendarDate(this.createdTo())}` });
    return chips;
  });

  hasActiveFilters = computed(() => this.activeChips().length > 0 || !!this.searchTerm().trim());

  summaryTotals = computed(() => {
    const rows = this.summary();
    const sum = (key: keyof AdjustmentMonthSummary) =>
      rows.reduce((acc, row) => acc + (parseFloat(String(row[key] ?? 0)) || 0), 0);
    return {
      adjustments: sum('adjustments'),
      manual_entry_lines: sum('manual_entry_lines'),
      manual_entry_value_mxn: sum('manual_entry_value_mxn'),
      reclassification_lines: sum('reclassification_lines'),
      reclassification_value_mxn: sum('reclassification_value_mxn'),
      total_value_mxn: sum('total_value_mxn'),
    };
  });

  constructor(
    private adjustments: InventoryAdjustmentService,
    private inventoryService: InventoryService,
    private dialog: MatDialog,
    private auth: AuthService,
    private toast: ToastService,
    private route: ActivatedRoute,
  ) {}

  get canCreate(): boolean {
    return this.auth.hasAdminRole() || this.auth.hasPermission(INVENTORY_ADJUSTMENT_PERMISSIONS.create);
  }

  ngOnInit(): void {
    this.inventoryService.getLocations().subscribe({ next: (locations) => this.locations.set(locations) });
    this.load();
    // Liga directa: /inventory/adjustments?id=… abre el ajuste.
    const id = this.route.snapshot.queryParamMap.get('id');
    if (id) this.openDetail(id);
  }

  load(): void {
    this.loading.set(true);
    this.table_config.update((config) => ({ ...config, loading: true }));
    const { page, limit } = this.paginationState();
    const fiscal = this.fiscalId() || undefined;
    const branch = fiscal ? this.branchId() || undefined : undefined;
    const filters: InventoryAdjustmentFilters = {
      search: this.appliedSearch().trim() || undefined,
      status: this.status() || undefined,
      fiscal_configuration_id: fiscal,
      billing_branch_id: branch,
      warehouse_id: branch ? this.warehouseId() || undefined : undefined,
      created_from: this.createdFrom() || undefined,
      created_to: this.createdTo() ? `${this.createdTo()}T23:59:59` : undefined,
    };
    this.adjustments.list(filters, page, limit).subscribe({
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
        this.toast.error(err?.message || 'No se pudieron cargar los ajustes');
      },
    });
  }

  private reload(): void {
    this.paginationState.update((state) => ({ ...state, page: 1 }));
    this.load();
    if (this.showSummary()) this.loadSummary();
  }

  onSearch(): void {
    this.appliedSearch.set(this.searchTerm().trim());
    this.reload();
  }

  clearSearch(): void {
    this.searchTerm.set('');
    if (!this.appliedSearch()) return;
    this.appliedSearch.set('');
    this.reload();
  }

  onFiscalChange(id: string): void {
    this.fiscalId.set(id);
    this.branchId.set('');
    this.warehouseId.set('');
    this.reload();
  }

  onBranchChange(id: string): void {
    this.branchId.set(id);
    this.warehouseId.set('');
    this.reload();
  }

  onWarehouseChange(id: string): void {
    this.warehouseId.set(id);
    this.reload();
  }

  onDateChange(field: 'from' | 'to', value: string): void {
    (field === 'from' ? this.createdFrom : this.createdTo).set(value || '');
    this.reload();
  }

  onStatSelect(key: string | null): void {
    const next = (key === (this.status() || null) ? '' : key ?? '') as InventoryAdjustmentStatus | '';
    if (next === this.status()) return;
    this.status.set(next);
    this.reload();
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
    this.reload();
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
    this.reload();
  }

  onPageChange(event: IPaginationEvent): void {
    this.paginationState.set({ page: event.page, limit: event.limit });
    this.load();
  }

  toggleSummary(): void {
    const next = !this.showSummary();
    this.showSummary.set(next);
    if (next) this.loadSummary();
  }

  loadSummary(): void {
    this.loadingSummary.set(true);
    this.adjustments.summary(6, this.fiscalId() || undefined).subscribe({
      next: (rows) => {
        this.summary.set(rows);
        this.loadingSummary.set(false);
      },
      error: (err) => {
        this.loadingSummary.set(false);
        this.toast.error(err?.message || 'No se pudo cargar el resumen');
      },
    });
  }

  openCreate(): void {
    this.dialog
      .open(AdjustmentDialogComponent, {
        ...ADJUSTMENT_DIALOG_OPTIONS,
        data: { warehouseId: this.warehouseId() || undefined },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) this.load();
      });
  }

  openDetail(id: string, event?: Event): void {
    event?.stopPropagation();
    this.dialog
      .open(AdjustmentDialogComponent, { ...ADJUSTMENT_DIALOG_OPTIONS, data: { adjustmentId: id } })
      .afterClosed()
      .subscribe(() => this.load());
  }

  fiscalLabel(fiscal: InventoryLocationFiscal): string {
    return fiscalOptionLabel(fiscal);
  }

  statusTone(status: InventoryAdjustmentStatus): string {
    return adjustmentStatusTone(status);
  }

  money(value: string | number | null | undefined): string {
    return adjustmentMoney(value);
  }

  warehouseName(row: InventoryAdjustment): string {
    return row.warehouse?.name?.trim() || '—';
  }

  warehouseContext(row: InventoryAdjustment): string {
    return [row.warehouse?.billing_branch_code, row.warehouse?.fiscal_razon_social]
      .map((value) => value?.trim())
      .filter(Boolean)
      .join(' · ');
  }

  productsLabel(row: InventoryAdjustment): string {
    const products = row.totals?.products ?? [];
    if (!products.length) return '—';
    return products.length === 1 ? products[0] : `${products[0]} +${products.length - 1}`;
  }

  linesLabel(row: InventoryAdjustment): string {
    const totals = row.totals;
    if (!totals?.lines) return 'Sin renglones';
    const parts: string[] = [];
    if (totals.reclassification_lines) parts.push(`${totals.reclassification_lines} reclasif.`);
    if (totals.manual_entry_lines) parts.push(`${totals.manual_entry_lines} manual${totals.manual_entry_lines === 1 ? '' : 'es'}`);
    return parts.join(' · ');
  }

  userName(row: InventoryAdjustment, field: 'created_by_user' | 'authorized_by_user'): string {
    const user = row[field];
    return user?.name?.trim() || user?.email || '—';
  }

  formatDate(value?: string | null): string {
    return formatCompactBusinessDate(value);
  }

  monthLabel(month: string): string {
    const [year, mm] = month.split('-');
    const index = Number(mm) - 1;
    return `${MONTHS[index] ?? mm} ${year?.slice(2) ?? ''}`;
  }

  cardMeta(row: InventoryAdjustment): string {
    return [this.formatDate(row.created_at), this.warehouseContext(row), this.productsLabel(row)].filter(Boolean).join(' · ');
  }

  private calendarDate(value: string): string {
    return formatCompactBusinessDate(`${value}T12:00:00`);
  }
}
