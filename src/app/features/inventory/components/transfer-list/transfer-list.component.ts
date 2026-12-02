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
import { MatDialog } from '@angular/material/dialog';
import { ArrowRight, LucideAngularModule, Plus, Search, X } from 'lucide-angular';
import { InventoryTransferService } from '../../services/inventory-transfer.service';
import { InventoryService } from '../../services/inventory.service';
import { InventoryTransfer, TransferFilters, TransferProductSummary } from '../../models/inventory-transfer.model';
import { InventoryLocationFiscal } from '../../models/inventory-location.model';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { TransferDetailDialogComponent } from '../transfer-detail-dialog/transfer-detail-dialog.component';
import { CreateTransferDialogComponent } from '../create-transfer-dialog/create-transfer-dialog.component';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { AuthService } from '../../../../core/services/auth.service';
import { PERMISSIONS } from '../../../../core/config/permissions.config';
import { transferStatusLabel, transferStatusLpTone } from '../../utils/transfer-status.util';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import {
  TransferLocationView,
  fiscalOptionLabel,
  fromTransferWarehouse,
  shortFiscalLabel,
} from '../../utils/transfer-location.util';

/** Opción del select de ubicación: razón social, sucursal o almacén en una sola lista. */
interface LocationOption {
  /** `f:<id>`, `b:<id>` o `w:<id>`. */
  value: string;
  label: string;
  fiscalId: string;
  branchId: string;
  warehouseId: string;
  /** Texto corto para el chip. */
  chip: string;
}

interface StatusCell {
  key: string | null;
  label: string;
  meta: string;
  tone?: 'late' | 'good';
}

/** Estados que filtran desde la tira de stats (el backend acepta `status`). */
const STATUS_CELLS: StatusCell[] = [
  { key: null, label: 'Todas', meta: 'Sin filtro de estado' },
  { key: 'pending', label: 'Pendientes', meta: 'Por enviar o recibir', tone: 'late' },
  { key: 'in_transit', label: 'En envío', meta: 'En camino al destino' },
  { key: 'received', label: 'Recibidas', meta: 'Completas en destino', tone: 'good' },
  { key: 'received_with_difference', label: 'Con diferencia', meta: 'Recibidas incompletas' },
  { key: 'cancelled', label: 'Canceladas', meta: 'Stock devuelto' },
];

@Component({
  selector: 'app-transfer-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DatatableWrapperComponent,
    LucideAngularModule,
    FilterClearButtonComponent,
    EmptyStageComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
  ],
  templateUrl: './transfer-list.component.html',
  styleUrl: './transfer-list.component.scss',
})
export class TransferListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate!: TemplateRef<unknown>;

  readonly Plus = Plus;
  readonly Search = Search;
  readonly X = X;
  readonly ArrowRight = ArrowRight;
  readonly Math = Math;
  readonly cardSkeletonSlots = [1, 2, 3, 4];

  /** Columnas que se ocultan primero si la tabla no cabe; su dato pasa debajo de otra celda. */
  private static readonly COLLAPSE_ORDER = ['created_by', 'created_at'];
  private static readonly RENDER_SLACK = 1.12;
  private static readonly ALL_COLUMNS = [
    { name: 'Folio', prop: 'folio', sortable: false, canAutoResize: false, width: 120 },
    { name: 'Productos', prop: 'product_name', sortable: false, canAutoResize: true, width: 230 },
    { name: 'Origen → destino', prop: 'route', sortable: false, canAutoResize: true, width: 300 },
    { name: 'Estado', prop: 'status', sortable: false, canAutoResize: false, width: 170 },
    { name: 'Creó', prop: 'created_by', sortable: false, canAutoResize: false, width: 150 },
    { name: 'Fecha', prop: 'created_at', sortable: false, canAutoResize: false, width: 96 },
  ];

  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  productHover = signal<{ top: number; left: number; products: TransferProductSummary[] } | null>(null);
  private productHideTimer: ReturnType<typeof setTimeout> | null = null;

  // Filtros aplicados
  searchTerm = signal('');
  statusFilter = signal<string | null>(null);
  sourceFiscalId = signal('');
  sourceBranchId = signal('');
  sourceWarehouseId = signal('');
  destFiscalId = signal('');
  destBranchId = signal('');
  destWarehouseId = signal('');
  createdFrom = signal('');
  createdTo = signal('');

  locations = signal<InventoryLocationFiscal[]>([]);

  /** Razón social → sucursal → almacén en una sola lista (con sangría). */
  readonly locationOptions = computed<LocationOption[]>(() => {
    const options: LocationOption[] = [];
    const indent = '   ';
    for (const fiscal of this.locations()) {
      const fiscalName = fiscalOptionLabel(fiscal);
      options.push({
        value: `f:${fiscal.id}`,
        label: fiscalName,
        fiscalId: fiscal.id,
        branchId: '',
        warehouseId: '',
        chip: fiscal.razon_social?.trim() || fiscalName,
      });
      for (const branch of fiscal.branches ?? []) {
        options.push({
          value: `b:${branch.id}`,
          label: `${indent}${branch.name}`,
          fiscalId: fiscal.id,
          branchId: branch.id,
          warehouseId: '',
          chip: branch.name,
        });
        for (const warehouse of branch.warehouses ?? []) {
          options.push({
            value: `w:${warehouse.id}`,
            label: `${indent}${indent}${warehouse.name}`,
            fiscalId: fiscal.id,
            branchId: branch.id,
            warehouseId: warehouse.id,
            chip: `${branch.name} · ${warehouse.name}`,
          });
        }
      }
    }
    return options;
  });

  readonly sourceValue = computed(() =>
    this.locationValue(this.sourceFiscalId(), this.sourceBranchId(), this.sourceWarehouseId())
  );
  readonly destValue = computed(() =>
    this.locationValue(this.destFiscalId(), this.destBranchId(), this.destWarehouseId())
  );

  readonly hasActiveFilters = computed(
    () =>
      !!(
        this.searchTerm().trim() ||
        this.statusFilter() ||
        this.sourceFiscalId() ||
        this.destFiscalId() ||
        this.createdFrom() ||
        this.createdTo()
      )
  );

  readonly activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.searchTerm().trim();
    if (term) chips.push({ key: 'search', label: `"${term}"` });
    const status = this.statusFilter();
    if (status) chips.push({ key: 'status', label: `Estado: ${transferStatusLabel(status)}` });
    const source = this.findOption(this.sourceValue());
    if (source) chips.push({ key: 'source', label: `Origen: ${source.chip}` });
    const dest = this.findOption(this.destValue());
    if (dest) chips.push({ key: 'dest', label: `Destino: ${dest.chip}` });
    if (this.createdFrom()) chips.push({ key: 'from', label: `Desde ${formatCompactBusinessDate(this.createdFrom())}` });
    if (this.createdTo()) chips.push({ key: 'to', label: `Hasta ${formatCompactBusinessDate(this.createdTo())}` });
    return chips;
  });

  private paginationState = signal({ page: 1, limit: 20 });

  /**
   * Tira de estados. No hay endpoint de conteos por estado, así que solo la celda
   * activa muestra el total (viene de la respuesta del listado); no se agregan llamadas.
   */
  readonly statItems = computed<StatStripItem[]>(() => {
    const active = this.statusFilter();
    const config = this.table_config();
    const total = config.loading ? null : config.totalResults ?? null;
    return STATUS_CELLS.map((cell) => ({
      key: cell.key,
      label: cell.label,
      count: cell.key === active ? total : null,
      meta: cell.meta,
      tone: cell.tone,
      hint: cell.key ? `Ver transferencias: ${transferStatusLabel(cell.key)}` : 'Ver todas las transferencias',
    }));
  });

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: TransferListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin transferencias', subtitle: 'No se encontraron transferencias de inventario' },
    columnMode: 'force',
    reorderable: false,
  });

  constructor(
    private transferService: InventoryTransferService,
    private inventoryService: InventoryService,
    private dialog: MatDialog,
    private authService: AuthService,
    private host: ElementRef<HTMLElement>
  ) {}

  get canCreateTransfer(): boolean {
    return (
      this.authService.hasPermission(PERMISSIONS.transfers.create) ||
      this.authService.hasPermission(PERMISSIONS.inventory.write) ||
      this.authService.hasPermission(PERMISSIONS.inventory.transfer) ||
      this.authService.hasPermission(PERMISSIONS.inventory.create)
    );
  }

  ngOnInit(): void {
    this.loadLocations();
    this.loadTransfers();
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.fitColumns(body.clientWidth));
    this.resizeObserver.observe(body);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    if (this.productHideTimer) clearTimeout(this.productHideTimer);
  }

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  /** Oculta columnas de menor prioridad hasta que la tabla quepa (nunca scroll horizontal). */
  private fitColumns(available: number): void {
    if (!available) return;
    const columns = TransferListComponent.ALL_COLUMNS;
    const hidden = new Set<string>();
    const widthOf = () =>
      columns.filter((column) => !hidden.has(column.prop)).reduce((sum, column) => sum + column.width, 0) *
      TransferListComponent.RENDER_SLACK;
    for (const prop of TransferListComponent.COLLAPSE_ORDER) {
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

  private loadLocations(): void {
    this.inventoryService.getLocations().subscribe({
      next: (locations) => this.locations.set(locations),
    });
  }

  loadTransfers(): void {
    this.table_config.update((c) => ({ ...c, loading: true }));

    const { page, limit } = this.paginationState();
    const sourceFiscal = this.sourceFiscalId() || undefined;
    const sourceBranch = sourceFiscal ? this.sourceBranchId() || undefined : undefined;
    const sourceWarehouse = sourceBranch ? this.sourceWarehouseId() || undefined : undefined;
    const destFiscal = this.destFiscalId() || undefined;
    const destBranch = destFiscal ? this.destBranchId() || undefined : undefined;
    const destWarehouse = destBranch ? this.destWarehouseId() || undefined : undefined;

    const filters: TransferFilters = {
      search: this.searchTerm().trim() || undefined,
      status: this.statusFilter() || undefined,
      source_fiscal_configuration_id: sourceFiscal,
      source_billing_branch_id: sourceBranch,
      source_warehouse_id: sourceWarehouse,
      destination_fiscal_configuration_id: destFiscal,
      destination_billing_branch_id: destBranch,
      destination_warehouse_id: destWarehouse,
      created_from: this.createdFrom() || undefined,
      created_to: this.createdTo() || undefined,
    };

    this.transferService.getTransfers(filters, { page, limit }).subscribe({
      next: (response) => {
        const transfers = response.data || [];
        this.table_config.update((c) => ({
          ...c,
          rows: transfers,
          totalResults: response.total || 0,
          page,
          limit,
          hasNext: page < (response.totalPages || 1),
          loading: false,
        }));
      },
      error: () => {
        this.table_config.update((c) => ({ ...c, loading: false }));
      },
    });
  }

  private reload(): void {
    this.paginationState.update((p) => ({ ...p, page: 1 }));
    this.loadTransfers();
  }

  onSearch(): void {
    this.reload();
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.reload();
  }

  onStatSelect(key: string | null): void {
    // Repetir el clic en la celda activa quita el filtro.
    this.statusFilter.set(key === this.statusFilter() ? null : key);
    this.reload();
  }

  onSourceChange(value: string): void {
    const option = this.findOption(value);
    this.sourceFiscalId.set(option?.fiscalId ?? '');
    this.sourceBranchId.set(option?.branchId ?? '');
    this.sourceWarehouseId.set(option?.warehouseId ?? '');
    this.reload();
  }

  onDestChange(value: string): void {
    const option = this.findOption(value);
    this.destFiscalId.set(option?.fiscalId ?? '');
    this.destBranchId.set(option?.branchId ?? '');
    this.destWarehouseId.set(option?.warehouseId ?? '');
    this.reload();
  }

  onFromChange(value: string): void {
    this.createdFrom.set(value || '');
    this.reload();
  }

  onToChange(value: string): void {
    this.createdTo.set(value || '');
    this.reload();
  }

  removeChip(key: string): void {
    switch (key) {
      case 'search':
        this.searchTerm.set('');
        break;
      case 'status':
        this.statusFilter.set(null);
        break;
      case 'source':
        this.sourceFiscalId.set('');
        this.sourceBranchId.set('');
        this.sourceWarehouseId.set('');
        break;
      case 'dest':
        this.destFiscalId.set('');
        this.destBranchId.set('');
        this.destWarehouseId.set('');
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
    this.statusFilter.set(null);
    this.sourceFiscalId.set('');
    this.sourceBranchId.set('');
    this.sourceWarehouseId.set('');
    this.destFiscalId.set('');
    this.destBranchId.set('');
    this.destWarehouseId.set('');
    this.createdFrom.set('');
    this.createdTo.set('');
    this.reload();
  }

  onPageChange(event: IPaginationEvent): void {
    this.paginationState.set({ page: event.page, limit: event.limit });
    this.loadTransfers();
  }

  openCreate(): void {
    this.dialog
      .open(CreateTransferDialogComponent, {
        data: {},
        width: 'min(1120px, 96vw)',
        height: 'min(860px, 92vh)',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'transfer-dialog-panel',
      })
      .afterClosed()
      .subscribe((success) => {
        if (success) this.loadTransfers();
      });
  }

  openTransferDetail(transfer: InventoryTransfer, event?: Event): void {
    event?.stopPropagation();
    this.dialog
      .open(TransferDetailDialogComponent, {
        data: { transferId: transfer.id },
        width: 'min(980px, 96vw)',
        maxWidth: '96vw',
        maxHeight: '92vh',
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) this.loadTransfers();
      });
  }

  // ---------- Presentación ----------
  statusLabel(status: string | null | undefined): string {
    return transferStatusLabel(status);
  }

  statusTone(status: string | null | undefined): string {
    return transferStatusLpTone(status);
  }

  formatDate(dateString: string | null | undefined): string {
    return formatCompactBusinessDate(dateString);
  }

  sourceView(transfer: InventoryTransfer): TransferLocationView {
    return fromTransferWarehouse(transfer.source_warehouse);
  }

  destView(transfer: InventoryTransfer): TransferLocationView {
    return fromTransferWarehouse(transfer.destination_warehouse);
  }

  branchName(view: TransferLocationView): string {
    return view.branchCode || '—';
  }

  /** Línea secundaria de una parada: almacén · clave de razón social. */
  stopSub(view: TransferLocationView): string {
    const fiscal = shortFiscalLabel(view);
    return [view.warehouseName !== '—' ? view.warehouseName : '', fiscal !== '—' ? fiscal : '']
      .filter(Boolean)
      .join(' · ');
  }

  stopTitle(view: TransferLocationView): string {
    return [view.fiscalName, view.branchCode, view.warehouseName].filter(Boolean).join(' · ');
  }

  hasManyProducts(item: InventoryTransfer): boolean {
    return this.productCount(item) > 1;
  }

  productCount(item: InventoryTransfer): number {
    return item.products?.length || item.products_count || 0;
  }

  itemsLabel(item: InventoryTransfer): string {
    const count = Math.max(1, this.productCount(item));
    return count === 1 ? '1 producto' : `${count} productos`;
  }

  creatorName(item: InventoryTransfer): string {
    return item.created_by_user?.name || '—';
  }

  showProductList(event: MouseEvent, item: InventoryTransfer): void {
    const products = item.products ?? [];
    if (products.length < 2) return;
    if (this.productHideTimer) clearTimeout(this.productHideTimer);
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 352;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 12));
    const height = Math.min(products.length, 8) * 44 + 40;
    const below = rect.bottom + 6;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below;
    this.productHover.set({ top, left, products });
  }

  hideProductList(): void {
    if (this.productHideTimer) clearTimeout(this.productHideTimer);
    this.productHideTimer = setTimeout(() => this.productHover.set(null), 140);
  }

  keepProductList(): void {
    if (this.productHideTimer) clearTimeout(this.productHideTimer);
  }

  productLine(product: TransferProductSummary): string {
    const qty = `${this.formatQty(product.quantity)} ${product.uom_name || ''}`.trim();
    return [qty, product.product_sku].filter(Boolean).join(' · ');
  }

  productTitle(item: InventoryTransfer): string {
    const products = item.products ?? [];
    return products[0]?.product_name || item.product_name || '—';
  }

  productSubtitle(item: InventoryTransfer): string {
    const products = item.products ?? [];
    return products[0]?.product_sku || item.product_sku || '';
  }

  quantityLabel(item: InventoryTransfer): string {
    const products = item.products ?? [];
    const uom = item.uom_name || products[0]?.uom_name || '';
    return `${this.formatQty(item.total_quantity || products[0]?.quantity)} ${uom}`.trim();
  }

  /** Resumen de productos para la tarjeta: nombre del único producto o "N productos". */
  productSummary(item: InventoryTransfer): string {
    if (this.hasManyProducts(item)) {
      const names = (item.products ?? []).map((product) => product.product_name).filter(Boolean);
      return names.slice(0, 2).join(', ') + (names.length > 2 ? '…' : '');
    }
    const sku = this.productSubtitle(item);
    return [this.productTitle(item), sku].filter(Boolean).join(' · ');
  }

  private findOption(value: string): LocationOption | undefined {
    if (!value) return undefined;
    return this.locationOptions().find((option) => option.value === value);
  }

  private locationValue(fiscalId: string, branchId: string, warehouseId: string): string {
    if (warehouseId) return `w:${warehouseId}`;
    if (branchId) return `b:${branchId}`;
    if (fiscalId) return `f:${fiscalId}`;
    return '';
  }

  private formatQty(value: string | number | undefined): string {
    const amount = parseFloat(String(value ?? 0));
    if (!Number.isFinite(amount)) return '0';
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(amount);
  }
}
