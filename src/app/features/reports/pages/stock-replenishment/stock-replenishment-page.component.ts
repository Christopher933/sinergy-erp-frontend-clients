import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, signal } from '@angular/core';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { ToastService } from '../../../../core/services/toast.service';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import {
  PurchaseTotals,
  StockReplenishmentBranchCell,
  StockReplenishmentReport,
  StockReplenishmentRow,
  StockReplenishmentStatus,
  StockReplenishmentVendor,
  buildPurchaseTotals,
} from '../../models/stock-replenishment.model';
import { StockReplenishmentService } from '../../services/stock-replenishment.service';
import {
  isCedisBranch,
  labelBranches,
  readBranchVisibility,
  resolveHiddenBranchIds,
  writeBranchVisibility,
} from '../../utils/branch-visibility';

const PERIOD_OPTIONS = [30, 60, 90] as const;
const COVER_OPTIONS = [15, 30, 45, 60] as const;
type PeriodDays = (typeof PERIOD_OPTIONS)[number];
type CoverDays = (typeof COVER_OPTIONS)[number];

/** Qué filas se ven: lo que hay que comprar (por defecto), agotados, traspasos o todo. */
type RowView = 'buy' | 'out' | 'transfer' | 'all';

/** Último proveedor y plazos elegidos: al volver a entrar el reporte ya sale armado. */
const PREFS_KEY = 'reporte-requerimiento-prefs-v1';

interface ReportPrefs {
  vendorId?: string;
  periodDays?: number;
  coverDays?: number;
}

const STATUS_LABEL: Record<StockReplenishmentStatus, string> = {
  out: 'Agotado',
  reorder: 'Reponer',
  fill: 'Completar',
  healthy: 'Alcanza',
  overstock: 'Sobra',
  no_movement: 'Sin venta',
};

const STATUS_TONE: Record<StockReplenishmentStatus, 'good' | 'warn' | 'bad' | 'info' | 'neutral'> = {
  out: 'bad',
  reorder: 'warn',
  fill: 'info',
  healthy: 'good',
  overstock: 'neutral',
  no_movement: 'neutral',
};

function readPrefs(): ReportPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as ReportPrefs) : {};
  } catch {
    return {};
  }
}

function writePrefs(prefs: ReportPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* sin almacenamiento: solo no se recuerda */
  }
}

@Component({
  selector: 'app-stock-replenishment-page',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, StatStripComponent],
  templateUrl: './stock-replenishment-page.component.html',
  styleUrl: './stock-replenishment-page.component.scss',
})
export class StockReplenishmentPageComponent implements OnInit {
  readonly periodOptions = PERIOD_OPTIONS;
  readonly coverOptions = COVER_OPTIONS;

  readonly vendors = signal<StockReplenishmentVendor[]>([]);
  readonly vendorsLoading = signal(true);
  readonly report = signal<StockReplenishmentReport | null>(null);
  readonly loading = signal(false);
  readonly vendorId = signal('');
  readonly vendorQuery = signal('');
  readonly vendorPickerOpen = signal(false);
  readonly periodDays = signal<PeriodDays>(30);
  readonly coverDays = signal<CoverDays>(30);
  readonly search = signal('');
  readonly view = signal<RowView>('buy');
  readonly branchPanelOpen = signal(false);
  readonly exporting = signal(false);
  readonly orderQty = signal<Record<string, number>>({});
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  private readonly hiddenBranchIds = signal<string[]>([]);

  readonly selectedVendor = computed(
    () => this.vendors().find((vendor) => vendor.id === this.vendorId()) ?? null,
  );

  /** Lista del buscador de proveedor: por nombre o RFC. */
  readonly filteredVendors = computed(() => {
    const term = this.vendorQuery().trim().toLocaleLowerCase('es');
    const vendors = this.vendors();
    if (!term) return vendors;
    return vendors.filter(
      (vendor) =>
        vendor.legal_name.toLocaleLowerCase('es').includes(term) ||
        (vendor.rfc ?? '').toLocaleLowerCase('es').includes(term),
    );
  });

  readonly rows = computed(() => this.report()?.rows ?? []);

  readonly visibleRows = computed(() => {
    const view = this.view();
    const term = this.search().trim().toLocaleLowerCase('es');
    const qty = this.orderQty();
    return this.rows().filter((row) => {
      if (view === 'buy' && (qty[row.product_id] ?? 0) <= 0) return false;
      if (view === 'out' && row.status !== 'out') return false;
      if (view === 'transfer' && !row.transfer_hint) return false;
      if (!term) return true;
      return (
        row.name.toLocaleLowerCase('es').includes(term) ||
        row.sku.toLocaleLowerCase('es').includes(term) ||
        (row.external_sku ?? '').toLocaleLowerCase('es').includes(term)
      );
    });
  });

  readonly supplierTotals = computed(() =>
    buildPurchaseTotals(this.rows(), (productId) => this.orderQty()[productId] ?? 0),
  );

  readonly visibleTotals = computed(() =>
    buildPurchaseTotals(this.visibleRows(), (productId) => this.orderQty()[productId] ?? 0),
  );

  readonly anyDirty = computed(() => this.rows().some((row) => this.isDirty(row)));

  readonly visibleBranches = computed(() => {
    const hidden = new Set(this.hiddenBranchIds());
    return labelBranches(this.report()?.branches ?? []).filter((branch) => !hidden.has(branch.id));
  });

  readonly branchChoices = computed(() => {
    const hidden = new Set(this.hiddenBranchIds());
    const onHand = new Map<string, number>();
    for (const row of this.rows()) {
      for (const cell of row.branches) {
        onHand.set(cell.branch_id, (onHand.get(cell.branch_id) ?? 0) + cell.on_hand);
      }
    }
    return labelBranches(this.report()?.branches ?? []).map((branch) => ({
      id: branch.id,
      label: branch.label,
      onHand: onHand.get(branch.id) ?? 0,
      cedis: isCedisBranch(branch.name),
      visible: !hidden.has(branch.id),
    }));
  });

  readonly hasUsdCost = computed(() => this.rows().some((row) => row.cost_currency === 'USD'));

  /** Tira de números: cada celda filtra la tabla; la inversión solo informa. */
  readonly stats = computed<StatStripItem[]>(() => {
    const current = this.report();
    if (!current) return [];
    const totals = this.supplierTotals();
    const transfers = current.rows.filter((row) => row.transfer_hint).length;
    return [
      {
        key: 'buy',
        label: 'Por comprar',
        count: totals.toBuyCount,
        meta: `${this.qty(totals.orderQty)} unidades`,
        hint: 'Productos con cantidad a comprar. Nace igual a lo recomendado y se puede cambiar.',
      },
      {
        key: 'out',
        label: 'Agotados',
        count: current.summary.out_of_stock_count,
        meta: 'sin existencia y con venta',
        tone: current.summary.out_of_stock_count > 0 ? 'late' : 'default',
      },
      {
        key: 'transfer',
        label: 'Traspasar',
        count: transfers,
        meta: 'una sucursal corta, el total alcanza',
        hint: 'En alguna sucursal se vendió más de lo que hay, pero entre todas alcanza. Conviene traspasar antes de comprar.',
      },
      {
        key: 'all',
        label: 'Todos',
        count: current.summary.product_count,
        meta: `${current.summary.no_movement_count} sin venta`,
      },
      {
        key: 'investment',
        label: 'Inversión',
        amount: this.money(totals.investment),
        meta: totals.potentialProfit
          ? `utilidad ${this.money(totals.potentialProfit)} · ${this.percent(totals.marginPercent)}`
          : 'cantidad × costo',
        hint: 'Cantidad a comprar × costo del proveedor, en pesos. Si el costo está en dólares se convierte con el tipo de cambio del día.',
        clickable: false,
      },
    ];
  });

  private readonly moneyFormat = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  private readonly qtyFormat = new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  constructor(
    private readonly reports: StockReplenishmentService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    const prefs = readPrefs();
    if (PERIOD_OPTIONS.includes(prefs.periodDays as PeriodDays)) {
      this.periodDays.set(prefs.periodDays as PeriodDays);
    }
    if (COVER_OPTIONS.includes(prefs.coverDays as CoverDays)) {
      this.coverDays.set(prefs.coverDays as CoverDays);
    }
    this.reports.listVendors().subscribe({
      next: (response) => {
        const vendors = response.vendors ?? [];
        this.vendors.set(vendors);
        this.vendorsLoading.set(false);
        const remembered = vendors.find((vendor) => vendor.id === prefs.vendorId);
        const initial = remembered ?? (vendors.length === 1 ? vendors[0] : null);
        if (initial) {
          this.vendorId.set(initial.id);
          this.loadReport();
        }
      },
      error: (error: unknown) => {
        this.vendorsLoading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron cargar los proveedores.'));
      },
    });
  }

  // ── Proveedor ──────────────────────────────────────────────────────────────
  openVendorPicker(): void {
    this.vendorQuery.set('');
    this.vendorPickerOpen.set(true);
  }

  onVendorInput(value: string): void {
    this.vendorQuery.set(value);
    this.vendorPickerOpen.set(true);
  }

  /** Al salir del buscador se cierra la lista (el clic en una opción usa mousedown). */
  closeVendorPicker(): void {
    window.setTimeout(() => this.vendorPickerOpen.set(false), 120);
  }

  onVendorKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.vendorPickerOpen.set(false);
      (event.target as HTMLInputElement).blur();
    } else if (event.key === 'Enter') {
      const first = this.filteredVendors()[0];
      if (first) {
        this.pickVendor(first);
        (event.target as HTMLInputElement).blur();
      }
    }
  }

  pickVendor(vendor: StockReplenishmentVendor): void {
    this.vendorPickerOpen.set(false);
    this.vendorQuery.set('');
    if (vendor.id === this.vendorId() && this.report()) return;
    this.vendorId.set(vendor.id);
    this.search.set('');
    this.view.set('buy');
    this.expanded.set(new Set());
    this.loadReport();
  }

  setPeriod(days: PeriodDays): void {
    if (this.periodDays() === days) return;
    this.periodDays.set(days);
    this.loadReport();
  }

  setCover(days: CoverDays): void {
    if (this.coverDays() === days) return;
    this.coverDays.set(days);
    this.loadReport();
  }

  setView(key: string | null): void {
    if (key === 'buy' || key === 'out' || key === 'transfer' || key === 'all') {
      this.view.set(key);
    }
  }

  loadReport(): void {
    const vendorId = this.vendorId();
    if (!vendorId) {
      this.report.set(null);
      this.orderQty.set({});
      return;
    }
    writePrefs({ vendorId, periodDays: this.periodDays(), coverDays: this.coverDays() });
    this.loading.set(true);
    this.reports
      .getReport({ vendor_id: vendorId, period_days: this.periodDays(), cover_days: this.coverDays() })
      .subscribe({
        next: (report) => {
          const nextQty: Record<string, number> = {};
          for (const row of report.rows) {
            nextQty[row.product_id] = row.recommended_qty;
          }
          this.orderQty.set(nextQty);
          this.hiddenBranchIds.set(resolveHiddenBranchIds(report.branches, readBranchVisibility()));
          this.report.set(report);
          this.loading.set(false);
          // Si no hay nada que comprar, se enseña todo para que no se vea vacío.
          if (this.view() === 'buy' && !report.rows.some((row) => row.recommended_qty > 0)) {
            this.view.set('all');
          }
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.report.set(null);
          this.toast.error(resolveHttpErrorMessage(error, 'No se pudo armar el reporte.'));
        },
      });
  }

  // ── Filas ──────────────────────────────────────────────────────────────────
  cell(row: StockReplenishmentRow, branchId: string): StockReplenishmentBranchCell {
    return (
      row.branches.find((branch) => branch.branch_id === branchId) ?? {
        branch_id: branchId,
        on_hand: 0,
        sold_qty: 0,
        difference: 0,
      }
    );
  }

  isExpanded(row: StockReplenishmentRow): boolean {
    return this.expanded().has(row.product_id);
  }

  toggleRow(row: StockReplenishmentRow): void {
    const next = new Set(this.expanded());
    if (next.has(row.product_id)) next.delete(row.product_id);
    else next.add(row.product_id);
    this.expanded.set(next);
  }

  statusLabel(status: StockReplenishmentStatus): string {
    return STATUS_LABEL[status];
  }

  statusTone(status: StockReplenishmentStatus): string {
    return STATUS_TONE[status];
  }

  /** Venta por día ya ajustada por la tendencia (la que se usa para "necesito"). */
  adjustedDaily(row: StockReplenishmentRow): number {
    return row.daily_rate * (row.trend_factor || 1);
  }

  trendNote(row: StockReplenishmentRow): string {
    if (row.trend === 'up') return `vende más que antes (${this.qty(row.previous_sold_qty)} el periodo anterior)`;
    if (row.trend === 'down') return `vende menos que antes (${this.qty(row.previous_sold_qty)} el periodo anterior)`;
    return '';
  }

  /** La cuenta del renglón en palabras: tengo, vendí, necesito, compro. */
  explain(row: StockReplenishmentRow): string {
    const report = this.report();
    const period = report?.period_days ?? this.periodDays();
    const cover = report?.cover_days ?? this.coverDays();
    const uom = row.uom_name ? ` ${row.uom_name.toLocaleLowerCase('es')}` : '';
    if (row.sold_qty <= 0) {
      return `Tienes ${this.qty(row.on_hand)}${uom} y no se vendió nada en ${period} días, así que no se recomienda comprar.`;
    }
    const daily = this.qty(this.adjustedDaily(row));
    const base = `Tienes ${this.qty(row.on_hand)}${uom}. Vendiste ${this.qty(row.sold_qty)} en ${period} días (≈ ${daily} por día). Para ${cover} días necesitas ${this.qty(row.max_stock)}.`;
    if (row.recommended_qty > 0) {
      return `${base} Compra ${this.qty(row.max_stock)} − ${this.qty(row.on_hand)} = ${this.qty(row.recommended_qty)}.`;
    }
    return `${base} Con lo que tienes alcanza${row.days_of_cover != null ? ` para ${this.qty(row.days_of_cover)} días` : ''}.`;
  }

  qtyOf(productId: string): number {
    return this.orderQty()[productId] ?? 0;
  }

  isDirty(row: StockReplenishmentRow): boolean {
    return Math.abs(this.qtyOf(row.product_id) - row.recommended_qty) > 0.0001;
  }

  setQty(productId: string, raw: string | number): void {
    const parsed = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
    const qty = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    this.orderQty.update((current) => ({ ...current, [productId]: qty }));
  }

  restoreRow(row: StockReplenishmentRow): void {
    this.orderQty.update((current) => ({ ...current, [row.product_id]: row.recommended_qty }));
  }

  restoreAll(): void {
    const next: Record<string, number> = {};
    for (const row of this.rows()) {
      next[row.product_id] = row.recommended_qty;
    }
    this.orderQty.set(next);
  }

  lineInvestment(row: StockReplenishmentRow): number | null {
    const qty = this.qtyOf(row.product_id);
    return row.unit_cost != null ? qty * row.unit_cost : null;
  }

  // ── Sucursales ─────────────────────────────────────────────────────────────
  setBranchVisible(branchId: string, visible: boolean): void {
    const hidden = new Set(this.hiddenBranchIds());
    if (visible) hidden.delete(branchId);
    else hidden.add(branchId);
    this.persistHidden(hidden);
  }

  hideCedis(): void {
    const hidden = new Set(this.hiddenBranchIds());
    for (const branch of this.report()?.branches ?? []) {
      if (isCedisBranch(branch.name)) hidden.add(branch.id);
    }
    this.persistHidden(hidden);
  }

  showAllBranches(): void {
    this.persistHidden(new Set());
  }

  // ── Excel ──────────────────────────────────────────────────────────────────
  async downloadExcel(): Promise<void> {
    const current = this.report();
    if (!current || this.exporting()) return;
    const rows = this.visibleRows();
    if (!rows.length) {
      this.toast.error('No hay productos para descargar.');
      return;
    }
    const branches = this.visibleBranches();
    const totals = this.visibleTotals();
    const branchSum = (branchId: string, field: 'on_hand' | 'sold_qty' | 'difference') =>
      rows.reduce((sum, row) => sum + this.cell(row, branchId)[field], 0);
    this.exporting.set(true);
    try {
      const { downloadStockReplenishmentExcel } = await import('../../utils/stock-replenishment-excel');
      await downloadStockReplenishmentExcel({
        vendorName: current.vendor.legal_name,
        rfc: current.vendor.rfc,
        periodLabel: current.period_label,
        periodDays: current.period_days,
        coverDays: current.cover_days,
        exchangeRate: current.exchange_rate,
        filterNote: this.filterNote(),
        branches: branches.map((branch) => ({ id: branch.id, name: branch.label })),
        rows: rows.map((row) => ({
          sku: row.sku,
          externalSku: row.external_sku && row.external_sku !== row.sku ? row.external_sku : null,
          name: row.name,
          uom: row.uom_name,
          status: this.excelStatus(row),
          cells: branches.map((branch) => {
            const value = this.cell(row, branch.id);
            return { onHand: value.on_hand, sold: value.sold_qty, difference: value.difference };
          }),
          averagePrice: row.average_price,
          unitCost: row.unit_cost,
          unitMargin: row.unit_margin,
          marginPercent: row.margin_percent,
          minStock: row.min_stock,
          maxStock: row.max_stock,
          daysOfCover: row.days_of_cover,
          recommendedQty: row.recommended_qty,
          orderQty: this.qtyOf(row.product_id),
        })),
        totals: {
          cells: branches.map((branch) => ({
            onHand: branchSum(branch.id, 'on_hand'),
            sold: branchSum(branch.id, 'sold_qty'),
            difference: branchSum(branch.id, 'difference'),
          })),
          potentialSales: totals.potentialSales,
          potentialProfit: totals.potentialProfit,
          marginPercent: totals.marginPercent,
          investment: totals.investment,
          recommendedQty: totals.recommendedQty,
          orderQty: totals.orderQty,
          toBuyCount: totals.toBuyCount,
          productCount: rows.length,
        },
      });
    } catch {
      this.toast.error('No se pudo armar el Excel.');
    } finally {
      this.exporting.set(false);
    }
  }

  // ── Formato ────────────────────────────────────────────────────────────────
  money(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return this.moneyFormat.format(value);
  }

  qty(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return this.qtyFormat.format(value);
  }

  percent(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(value)}%`;
  }

  totalsLabel(totals: PurchaseTotals): string {
    return totals.toBuyCount === 1 ? '1 producto' : `${totals.toBuyCount} productos`;
  }

  viewLabel(): string {
    switch (this.view()) {
      case 'buy':
        return 'por comprar';
      case 'out':
        return 'agotados';
      case 'transfer':
        return 'para traspasar';
      default:
        return 'todos';
    }
  }

  private persistHidden(hidden: Set<string>): void {
    const branches = this.report()?.branches ?? [];
    const hiddenIds = branches.filter((branch) => hidden.has(branch.id)).map((branch) => branch.id);
    this.hiddenBranchIds.set(hiddenIds);
    writeBranchVisibility({ hiddenIds, seenIds: branches.map((branch) => branch.id) });
  }

  private filterNote(): string | null {
    const parts: string[] = [];
    const term = this.search().trim();
    if (term) parts.push(`búsqueda “${term}”`);
    if (this.view() !== 'all') parts.push(this.viewLabel());
    return parts.length ? parts.join(' · ') : null;
  }

  private excelStatus(row: StockReplenishmentRow): string {
    const parts = [this.statusLabel(row.status)];
    if (row.trend === 'up') parts.push('Sube');
    if (row.trend === 'down') parts.push('Baja');
    if (row.transfer_hint) parts.push('Traspasar');
    return parts.join(' · ');
  }
}
