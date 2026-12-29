import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, formatDate as ngFormatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { LucideAngularModule, ArrowLeft, ChevronDown, Download, Info, Loader2, Search, X } from 'lucide-angular';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { PaginationComponent } from '../../../../core/components/pagination/pagination.component';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { FilterChip, FilterChipsComponent, PageHeaderComponent } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { canViewInventoryMargin } from '../../utils/inventory-margin-access.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { VendorService } from '../../../settings/services/vendor.service';
import { Vendor } from '../../../settings/models/vendor.model';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { OrderDetailDialogComponent } from '../../../purchase-orders/components/order-detail-dialog/order-detail-dialog.component';
import { InventoryService } from '../../services/inventory.service';
import { InventoryStockFlowService } from '../../services/inventory-stock-flow.service';
import { InventoryLocationFiscal } from '../../models/inventory-location.model';
import {
  StockFlowFiltersApplied,
  StockFlowLedgerRow,
  StockFlowPeriod,
  StockFlowQueryParams,
  StockFlowSummaryRow,
  StockFlowTotalizedRow,
  StockFlowView,
} from '../../models/inventory-stock-flow.model';
import { TransferDetailDialogComponent } from '../transfer-detail-dialog/transfer-detail-dialog.component';
import { AuditDetailDialogComponent } from '../audit-detail-dialog/audit-detail-dialog.component';
import { BatchDetailDialogComponent } from '../batch-detail-dialog/batch-detail-dialog.component';
import { AUDIT_DETAIL_DIALOG_OPTIONS } from '../../config/audit-dialog.config';
import { BATCH_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/batch-detail-dialog.config';

type StockFlowVendorOption = Vendor & { display_name: string };

/** Grupos de columnas del resumen / totalizado (bandas de color en el encabezado). */
type FlowGroupKey = 'ini' | 'in' | 'out' | 'xfer' | 'adj' | 'fin';

type FlowValueKey = Exclude<
  keyof StockFlowTotalizedRow,
  'billing_branch_id' | 'billing_branch_name' | 'fiscal_configuration_name'
>;

interface FlowColumn {
  key: FlowValueKey;
  label: string;
  group: FlowGroupKey;
  kind: 'qty' | 'money';
  /** Tono cuando el valor no es cero (entradas verdes, salidas rojas). */
  tone?: 'in' | 'out';
}

interface FlowGroup {
  key: FlowGroupKey;
  label: string;
  span: number;
}

interface FlowMovement {
  label: string;
  value: string;
  tone: 'in' | 'out' | 'neutral';
}

/** Fila con valores numéricos (fila del API o pie de totales). */
type FlowValues = Partial<Record<FlowValueKey, string | number | null>>;

const GROUP_LABELS: Record<FlowGroupKey, string> = {
  ini: 'Inicial',
  in: 'Compras',
  out: 'Ventas',
  xfer: 'Transf.',
  adj: 'Ajustes',
  fin: 'Final',
};

// Columnas en orden. Las de dinero solo se muestran con permiso de margen.
const FLOW_COLUMNS: FlowColumn[] = [
  { key: 'opening_qty', label: 'Cant', group: 'ini', kind: 'qty' },
  { key: 'opening_cost_mxn', label: 'Costo', group: 'ini', kind: 'money' },
  { key: 'opening_sale_mxn', label: 'Venta', group: 'ini', kind: 'money' },
  { key: 'purchases_qty', label: 'Cant', group: 'in', kind: 'qty', tone: 'in' },
  { key: 'purchases_cost_mxn', label: 'Costo', group: 'in', kind: 'money' },
  { key: 'sales_qty', label: 'Cant', group: 'out', kind: 'qty', tone: 'out' },
  { key: 'sales_cost_mxn', label: 'COGS', group: 'out', kind: 'money' },
  { key: 'sales_revenue_mxn', label: 'Ingreso', group: 'out', kind: 'money' },
  { key: 'transfer_in_qty', label: 'Ent.', group: 'xfer', kind: 'qty', tone: 'in' },
  { key: 'transfer_out_qty', label: 'Sal.', group: 'xfer', kind: 'qty', tone: 'out' },
  { key: 'adjustments_qty', label: 'Cant', group: 'adj', kind: 'qty' },
  { key: 'adjustments_cost_mxn', label: 'Costo', group: 'adj', kind: 'money' },
  { key: 'closing_qty', label: 'Cant', group: 'fin', kind: 'qty' },
  { key: 'closing_cost_mxn', label: 'Costo', group: 'fin', kind: 'money' },
  { key: 'closing_sale_mxn', label: 'Venta', group: 'fin', kind: 'money' },
];

const PERIOD_OPTIONS: { value: StockFlowPeriod; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
  { value: 'range', label: 'Rango' },
];

@Component({
  selector: 'app-inventory-stock-flow',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatAutocompleteModule,
    LucideAngularModule,
    EmptyStageComponent,
    PaginationComponent,
    PageHeaderComponent,
    FilterChipsComponent,
    FilterClearButtonComponent,
  ],
  templateUrl: './inventory-stock-flow.component.html',
  styleUrl: './inventory-stock-flow.component.scss',
})
export class InventoryStockFlowComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly stockFlowService = inject(InventoryStockFlowService);
  private readonly inventoryService = inject(InventoryService);
  private readonly vendorService = inject(VendorService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);

  readonly ArrowLeft = ArrowLeft;
  readonly ChevronDown = ChevronDown;
  readonly Download = Download;
  readonly Info = Info;
  readonly Loader2 = Loader2;
  readonly Search = Search;
  readonly X = X;

  readonly periodOptions = PERIOD_OPTIONS;
  readonly pageSizeOptions = [25, 50, 100];

  readonly emptyParams = {
    icon_size: 28,
    row_gap: 12,
    width: 52,
    height: 52,
    wrapper_icon_circle: true,
  };

  // ---------- Estado (signals: la app no usa zone.js) ----------
  readonly canViewMargin = signal(canViewInventoryMargin(this.auth));
  readonly view = signal<StockFlowView>('summary');
  readonly datePreset = signal<StockFlowPeriod>('month');
  readonly customDateFrom = signal('');
  readonly customDateTo = signal('');
  readonly fiscalConfigurationId = signal('');
  readonly billingBranchId = signal('');
  readonly vendorId = signal('');
  readonly vendorSearch = signal('');
  readonly vendorOptions = signal<StockFlowVendorOption[]>([]);
  readonly filteredVendors = signal<StockFlowVendorOption[]>([]);
  readonly loadingVendors = signal(false);
  readonly productId = signal('');
  /** Nombre del producto filtrado (para el chip). */
  readonly productLabel = signal('');
  readonly search = signal('');
  /** Búsqueda con la que se cargó el reporte (para el chip). */
  readonly appliedSearch = signal('');
  readonly page = signal(1);
  readonly limit = signal(50);

  readonly locations = signal<InventoryLocationFiscal[]>([]);
  readonly summary = signal<StockFlowSummaryRow[]>([]);
  readonly totalized = signal<StockFlowTotalizedRow[]>([]);
  readonly ledger = signal<StockFlowLedgerRow[]>([]);
  readonly filtersApplied = signal<StockFlowFiltersApplied | null>(null);
  readonly total = signal(0);
  readonly totalPages = signal(0);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  // ---------- Derivados ----------
  readonly branchOptions = computed(() => {
    const fiscal = this.locations().find((f) => f.id === this.fiscalConfigurationId());
    return fiscal?.branches ?? [];
  });

  readonly rangeIncomplete = computed(
    () => this.datePreset() === 'range' && (!this.customDateFrom() || !this.customDateTo()),
  );

  readonly fiscalRequired = computed(() => !this.fiscalConfigurationId());

  readonly vendorSearchTerm = computed(() => this.vendorSearch().trim().toLowerCase());

  /** Columnas visibles según el permiso de margen. */
  readonly flowColumns = computed(() =>
    FLOW_COLUMNS.filter((c) => c.kind === 'qty' || this.canViewMargin()),
  );

  /** Bandas del encabezado agrupado (colspan por grupo). */
  readonly flowGroups = computed<FlowGroup[]>(() => {
    const groups: FlowGroup[] = [];
    for (const col of this.flowColumns()) {
      const last = groups[groups.length - 1];
      if (last && last.key === col.group) last.span++;
      else groups.push({ key: col.group, label: GROUP_LABELS[col.group], span: 1 });
    }
    return groups;
  });

  /** Primera columna de cada grupo (lleva separador vertical). */
  readonly groupStarts = computed(() => {
    const starts = new Set<FlowValueKey>();
    let last: FlowGroupKey | null = null;
    for (const col of this.flowColumns()) {
      if (col.group !== last) starts.add(col.key);
      last = col.group;
    }
    return starts;
  });

  /** Subtítulo del header: rango del periodo en formato `MMM d yy`. */
  readonly periodLabel = computed(() => {
    const applied = this.filtersApplied();
    const from = applied?.date_from || this.customDateFrom();
    const to = applied?.date_to || this.customDateTo();
    if (!from) return applied?.period_label?.trim() || null;
    const fromLabel = this.formatDay(from);
    if (!to || to.slice(0, 10) === from.slice(0, 10)) return fromLabel;
    return `${fromLabel} — ${this.formatDay(to)}`;
  });

  readonly totalizedFooterLabel = computed(() =>
    this.totalPages() > 1 ? 'Subtotal página' : 'Total global',
  );

  readonly selectedVendorLabel = computed(
    () => this.vendorOptions().find((v) => v.id === this.vendorId())?.display_name || '',
  );

  readonly activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const branch = this.branchOptions().find((b) => b.id === this.billingBranchId());
    if (branch) chips.push({ key: 'branch', label: `Sucursal: ${branch.name}` });
    if (this.vendorId()) {
      chips.push({ key: 'vendor', label: `Proveedor: ${this.selectedVendorLabel() || 'seleccionado'}` });
    }
    if (this.productId() && this.view() !== 'totalized') {
      chips.push({ key: 'product', label: `Producto: ${this.productLabel() || 'seleccionado'}` });
    }
    const term = this.appliedSearch();
    if (term && this.view() !== 'totalized') chips.push({ key: 'search', label: `"${term}"` });
    return chips;
  });

  readonly hasActiveFilters = computed(() => this.activeChips().length > 0);

  /** Pie del totalizado (solo filas de la página actual) */
  readonly totalizedTotals = computed<FlowValues>(() => {
    const rows = this.totalized();
    const totals: FlowValues = {};
    for (const col of FLOW_COLUMNS) {
      totals[col.key] = rows.reduce((acc, r) => acc + (parseFloat(String(r[col.key] ?? '')) || 0), 0);
    }
    return totals;
  });

  readonly displayVendor = (value: StockFlowVendorOption | string | null): string => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return value.display_name || this.formatVendorLabel(value);
  };

  ngOnInit(): void {
    this.loadVendorOptions();

    this.inventoryService.getLocations().subscribe({
      next: (data) => {
        const list = data ?? [];
        this.locations.set(list);
        if (!this.fiscalConfigurationId() && list.length > 0) {
          this.fiscalConfigurationId.set(list[0].id);
        }
        this.loadReport();
      },
      error: () => {
        this.locations.set([]);
        this.loadReport();
      },
    });
  }

  // ---------- Vista y periodo ----------
  setView(view: StockFlowView): void {
    if (this.view() === view) return;
    this.view.set(view);
    if (view === 'totalized') {
      this.productId.set('');
      this.productLabel.set('');
      this.search.set('');
    }
    this.resetPageAndLoad();
  }

  onPeriodChange(period: StockFlowPeriod): void {
    if (period === 'range') {
      // Rango: si no hay fechas, últimos 30 días (igual que el selector de reportes).
      if (!this.customDateFrom() || !this.customDateTo()) {
        const to = new Date();
        const from = new Date(to);
        from.setDate(from.getDate() - 30);
        this.customDateFrom.set(this.toInputDate(from));
        this.customDateTo.set(this.toInputDate(to));
      }
      this.onRangeChange({ dateFrom: this.customDateFrom(), dateTo: this.customDateTo() });
      return;
    }
    if (this.datePreset() === period) return;
    this.datePreset.set(period);
    this.customDateFrom.set('');
    this.customDateTo.set('');
    this.resetPageAndLoad();
  }

  onRangeChange(range: { dateFrom: string; dateTo: string }): void {
    this.datePreset.set('range');
    this.customDateFrom.set(range.dateFrom);
    this.customDateTo.set(range.dateTo);
    this.resetPageAndLoad();
  }

  onRangeInput(edge: 'from' | 'to', value: string): void {
    let from = edge === 'from' ? value ?? '' : this.customDateFrom();
    let to = edge === 'to' ? value ?? '' : this.customDateTo();
    if (from && to && from > to) [from, to] = [to, from];
    this.customDateFrom.set(from);
    this.customDateTo.set(to);
    if (from && to) this.onRangeChange({ dateFrom: from, dateTo: to });
  }

  // ---------- Filtros ----------
  onFiscalChange(value: string): void {
    this.fiscalConfigurationId.set(value ?? '');
    this.billingBranchId.set('');
    this.resetPageAndLoad();
  }

  onBranchChange(value: string): void {
    this.billingBranchId.set(value ?? '');
    this.resetPageAndLoad();
  }

  onVendorSearchFocus(): void {
    this.filteredVendors.set(this.filterVendorsLocally(this.vendorSearch()));
    if (!this.vendorOptions().length && !this.loadingVendors()) {
      this.loadVendorOptions();
    }
  }

  onVendorSearchChange(value: unknown): void {
    if (value && typeof value === 'object') {
      return;
    }
    const term = typeof value === 'string' ? value : '';
    this.vendorSearch.set(term);
    this.filteredVendors.set(this.filterVendorsLocally(term));
    if (this.vendorId() && term.trim() !== this.selectedVendorLabel()) {
      this.vendorId.set('');
    }
  }

  onVendorSelected(vendor: StockFlowVendorOption | null): void {
    if (!vendor) {
      this.vendorId.set('');
      this.vendorSearch.set('');
      this.filteredVendors.set(this.vendorOptions());
      this.resetPageAndLoad();
      return;
    }
    this.vendorId.set(vendor.id);
    this.vendorSearch.set(vendor.display_name);
    this.resetPageAndLoad();
  }

  onVendorPickerBlur(): void {
    // blur corre antes que optionSelected; esperar a que se aplique la opción.
    setTimeout(() => {
      if (this.vendorId()) {
        this.vendorSearch.set(this.selectedVendorLabel());
        return;
      }
      if (this.vendorSearch().trim()) {
        this.vendorSearch.set('');
        this.filteredVendors.set(this.vendorOptions());
      }
    }, 150);
  }

  onSearch(): void {
    if (this.view() === 'totalized') return;
    this.resetPageAndLoad();
  }

  clearSearch(): void {
    this.search.set('');
    if (this.appliedSearch()) this.resetPageAndLoad();
  }

  clearProductFilter(): void {
    this.productId.set('');
    this.productLabel.set('');
    this.resetPageAndLoad();
  }

  removeChip(key: string): void {
    switch (key) {
      case 'branch':
        this.onBranchChange('');
        return;
      case 'vendor':
        this.onVendorSelected(null);
        return;
      case 'product':
        this.clearProductFilter();
        return;
      case 'search':
        this.clearSearch();
        return;
    }
  }

  /** Limpia sucursal, proveedor, producto y búsqueda. La razón social es obligatoria. */
  clearFilters(): void {
    this.billingBranchId.set('');
    this.vendorId.set('');
    this.vendorSearch.set('');
    this.filteredVendors.set(this.vendorOptions());
    this.productId.set('');
    this.productLabel.set('');
    this.search.set('');
    this.resetPageAndLoad();
  }

  onPageChange(event: { page?: number; limit?: number }): void {
    if (event.limit != null && event.limit !== this.limit()) {
      this.limit.set(event.limit);
      this.page.set(1);
    } else if (event.page != null) {
      this.page.set(event.page);
    }
    this.loadReport();
  }

  // ---------- Acciones de fila ----------
  openLedgerForProduct(row: StockFlowSummaryRow): void {
    this.productId.set(row.product_id);
    this.productLabel.set(row.product_name || row.product_sku || '');
    this.billingBranchId.set(row.billing_branch_id);
    this.view.set('ledger');
    this.resetPageAndLoad();
  }

  openProductDetail(productId: string, event?: Event): void {
    event?.stopPropagation();
    if (!productId) return;
    this.dialog
      .open(ProductDetailModalComponent, {
        ...PRODUCT_DETAIL_DIALOG_CONFIG,
        data: { product: { id: productId }, isNew: false },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed === true) this.loadReport();
      });
  }

  canOpenReference(row: StockFlowLedgerRow): boolean {
    return !!(row.reference_id && row.reference_type && row.reference_folio);
  }

  openReference(row: StockFlowLedgerRow, event?: Event): void {
    event?.stopPropagation();
    if (!this.canOpenReference(row) || !row.reference_id) return;

    switch (row.reference_type) {
      case 'sales_order':
        this.dialog.open(SalesOrderDetailDialogComponent, {
          ...ORDER_DETAIL_DIALOG_OPTIONS,
          data: { orderId: row.reference_id },
        });
        return;
      case 'purchase_order':
        this.dialog.open(OrderDetailDialogComponent, {
          ...ORDER_DETAIL_DIALOG_OPTIONS,
          data: { orderId: row.reference_id },
        });
        return;
      case 'inventory_transfer':
        this.dialog.open(TransferDetailDialogComponent, {
          data: { transferId: row.reference_id },
          width: 'min(1100px, 96vw)',
          maxWidth: '96vw',
          maxHeight: '92vh',
        });
        return;
      case 'inventory_audit':
        this.dialog
          .open(AuditDetailDialogComponent, {
            ...AUDIT_DETAIL_DIALOG_OPTIONS,
            data: { auditId: row.reference_id },
          })
          .afterClosed()
          .subscribe((posted) => {
            if (posted === true) this.loadReport();
          });
        return;
      case 'inventory_batch':
        this.dialog
          .open(BatchDetailDialogComponent, {
            ...BATCH_DETAIL_DIALOG_OPTIONS,
            data: { batchId: row.reference_id },
          })
          .afterClosed()
          .subscribe((changed) => {
            if (changed === true) this.loadReport();
          });
        return;
      default:
        this.toast.error('No se puede abrir este documento desde el flujo');
    }
  }

  /** Tono del punto de estado (.lp-status) según el tipo de movimiento. */
  movementTone(type: string): 'good' | 'bad' | 'warn' | 'neutral' | 'info' {
    switch (type) {
      case 'purchase_receipt':
      case 'import':
      case 'transfer_in':
      case 'sale_reversal':
      case 'manual_entry':
        return 'good';
      case 'sale':
      case 'transfer_out':
      case 'purchase_reversal':
        return 'bad';
      case 'audit_adjustment':
      case 'reclassification':
        return 'warn';
      case 'opening_balance':
        return 'neutral';
      default:
        return 'info';
    }
  }

  // ---------- Carga y exportación ----------
  loadReport(): void {
    if (this.rangeIncomplete() || this.fiscalRequired()) {
      this.summary.set([]);
      this.totalized.set([]);
      this.ledger.set([]);
      this.filtersApplied.set(null);
      this.total.set(0);
      this.totalPages.set(0);
      this.loading.set(false);
      return;
    }

    const query = this.currentQuery();
    this.appliedSearch.set(query.search ?? '');
    this.loading.set(true);
    this.stockFlowService.getReport(query).subscribe({
      next: (res) => {
        // El permiso puede llegar después de crear el componente.
        this.canViewMargin.set(canViewInventoryMargin(this.auth));
        this.filtersApplied.set(res.filters_applied);
        this.summary.set(res.summary ?? []);
        this.totalized.set(res.totalized ?? []);
        this.ledger.set(res.ledger ?? []);
        this.total.set(Number(res.total ?? 0));
        this.totalPages.set(Number(res.total_pages ?? 0));
        this.page.set(Number(res.page ?? this.page()));
        this.limit.set(Number(res.limit ?? this.limit()));
        if (this.productId() && !this.productLabel()) {
          const match = (res.ledger ?? []).find((r) => r.product_id === this.productId());
          if (match) this.productLabel.set(match.product_name || match.product_sku || '');
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.summary.set([]);
        this.totalized.set([]);
        this.ledger.set([]);
        this.total.set(0);
        this.totalPages.set(0);
        this.toast.error(resolveHttpErrorMessage(err, 'No se pudo cargar el reporte'));
      },
    });
  }

  downloadExcel(): void {
    if (this.rangeIncomplete() || this.fiscalRequired() || this.exporting()) return;
    this.exporting.set(true);
    const query = this.currentQuery();
    delete query.page;
    delete query.limit;
    this.stockFlowService.exportExcel(query).subscribe({
      next: ({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: (err) => {
        this.exporting.set(false);
        this.toast.error(
          err instanceof Error
            ? err.message
            : resolveHttpErrorMessage(err, 'No se pudo descargar el Excel'),
        );
      },
    });
  }

  // ---------- Formato de celdas ----------
  /** Texto de una celda numérica del resumen / totalizado. */
  cellText(row: FlowValues, col: FlowColumn): string {
    const value = row[col.key];
    return col.kind === 'money' ? this.formatMoney(value) : this.formatQty(value);
  }

  /** Clases de una celda: banda del grupo, cero tenue, negativo rojo, tono de entrada/salida. */
  cellClass(row: FlowValues, col: FlowColumn): string {
    const n = this.toNumber(row[col.key]);
    const classes = ['sf-num', `g-${col.group}`];
    if (this.groupStarts().has(col.key)) classes.push('is-gstart');
    if (col.group === 'fin') classes.push('is-final');
    if (col.kind === 'money') classes.push('is-money');
    if (!n) classes.push('is-zero');
    else if (n < 0) classes.push('is-neg');
    else if (col.tone) classes.push(`is-${col.tone}`);
    return classes.join(' ');
  }

  /** Movimientos distintos de cero (tarjetas en pantallas chicas). */
  /** Línea gris de la tarjeta móvil: contexto · movimientos distintos de cero. */
  flowMeta(row: FlowValues, context?: string | null): string {
    const moves = this.movementsOf(row).map((m) => `${m.label} ${m.value}`);
    const parts = [context?.trim() || '', ...(moves.length ? moves : ['Sin movimientos'])];
    return parts.filter(Boolean).join(' · ');
  }

  /** Línea gris de la tarjeta del flujo: SKU · sucursal · descripción · costo. */
  ledgerMeta(row: StockFlowLedgerRow): string {
    const parts = [row.product_sku, row.billing_branch_name, row.description];
    if (this.canViewMargin() && !this.isZero(row.cost_amount_mxn)) {
      parts.push(`Costo ${this.formatMoney(row.cost_amount_mxn)}`);
    }
    return parts.filter(Boolean).join(' · ');
  }

  movementsOf(row: FlowValues): FlowMovement[] {
    const items: FlowMovement[] = [];
    const push = (label: string, key: FlowValueKey, sign: 1 | -1) => {
      const n = this.toNumber(row[key]);
      if (!n) return;
      const signed = n * sign;
      items.push({
        label,
        value: `${signed > 0 ? '+' : '−'}${this.formatQty(Math.abs(n))}`,
        tone: signed > 0 ? 'in' : 'out',
      });
    };
    push('Compras', 'purchases_qty', 1);
    push('Ventas', 'sales_qty', -1);
    push('Transf. ent.', 'transfer_in_qty', 1);
    push('Transf. sal.', 'transfer_out_qty', -1);
    const adj = this.toNumber(row.adjustments_qty);
    if (adj) {
      items.push({
        label: 'Ajustes',
        value: `${adj > 0 ? '+' : '−'}${this.formatQty(Math.abs(adj))}`,
        tone: adj > 0 ? 'in' : 'out',
      });
    }
    return items;
  }

  isZero(value: string | number | null | undefined): boolean {
    return !this.toNumber(value);
  }

  isNegative(value: string | number | null | undefined): boolean {
    return this.toNumber(value) < 0;
  }

  formatQty(value: string | number | null | undefined): string {
    if (value == null || value === '') return '—';
    const n = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(n)) return String(value);
    return n.toLocaleString('es-MX', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    });
  }

  formatMoney(value: string | number | null | undefined): string {
    if (value == null || value === '') return '—';
    const n = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(n)) return String(value);
    return n.toLocaleString('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  /** Fecha del movimiento en formato `MMM d yy`. El saldo inicial es día calendario. */
  formatDate(iso: string, calendarDay = false): string {
    if (calendarDay) {
      const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
      if (match) return this.formatDay(match[1]);
    }
    const date = parseApiDateTime(iso);
    return date ? ngFormatDate(date, 'MMM d yy', 'en-US') : '—';
  }

  /** Día calendario (`YYYY-MM-DD…`) en formato `MMM d yy`, sin corrimiento de zona. */
  private formatDay(value: string): string {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return value;
    return ngFormatDate(new Date(y, m - 1, d), 'MMM d yy', 'en-US');
  }

  private toNumber(value: string | number | null | undefined): number {
    if (value == null || value === '') return 0;
    const n = typeof value === 'number' ? value : parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  }

  private toInputDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private loadVendorOptions(): void {
    this.loadingVendors.set(true);
    this.vendorService.getAllActiveVendors().subscribe({
      next: (list) => {
        this.vendorOptions.set(
          (list ?? []).map((vendor) => ({
            ...vendor,
            display_name: this.formatVendorLabel(vendor),
          })),
        );
        this.filteredVendors.set(this.filterVendorsLocally(this.vendorSearch()));
        this.loadingVendors.set(false);
      },
      error: () => {
        this.vendorOptions.set([]);
        this.filteredVendors.set([]);
        this.loadingVendors.set(false);
      },
    });
  }

  private filterVendorsLocally(term: string): StockFlowVendorOption[] {
    const query = term.trim().toLowerCase();
    const options = this.vendorOptions();
    if (!query) return options;
    return options.filter((vendor) => {
      const haystack = `${vendor.display_name || ''} ${vendor.company_name || ''} ${vendor.name || ''} ${vendor.rfc || ''}`.toLowerCase();
      return haystack.includes(query);
    });
  }

  private formatVendorLabel(vendor: Vendor): string {
    const name = (vendor.company_name || vendor.name || '').trim();
    const rfc = (vendor.rfc || '').trim();
    return rfc ? `${name} (${rfc})` : name;
  }

  private resetPageAndLoad(): void {
    this.page.set(1);
    this.loadReport();
  }

  private currentQuery(): StockFlowQueryParams {
    const totalized = this.view() === 'totalized';
    return {
      period: this.datePreset(),
      view: this.view(),
      date_from: this.customDateFrom() || undefined,
      date_to: this.customDateTo() || undefined,
      fiscal_configuration_id: this.fiscalConfigurationId(),
      billing_branch_id: this.billingBranchId() || undefined,
      vendor_id: this.vendorId() || undefined,
      product_id: totalized ? undefined : this.productId() || undefined,
      search: totalized ? undefined : this.search().trim() || undefined,
      page: this.page(),
      limit: this.limit(),
    };
  }
}
