import { ChangeDetectionStrategy, Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { Download, Loader2, LucideAngularModule } from 'lucide-angular';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { ToastService } from '../../../../core/services/toast.service';
import { SalesReportService } from '../../services/sales-report.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Branch } from '../../../settings/models/branch.model';
import {
  SELLER_ORDERS_DIALOG_PANEL,
  SellerOrdersDialogComponent,
} from '../../components/seller-orders-dialog/seller-orders-dialog.component';
import {
  SalesGoalMetricType,
  SalesReportApiRow,
  SalesReportFiltersApplied,
  SalesReportGoals,
  SalesReportPeriod,
  SalesReportQueryParams,
  SalesReportSummary,
  SalesReportSummaryBranch,
  SalesReportView,
  SellerSalesRow,
} from '../../models/sales-report.model';

/** Opciones del segmentado de periodo (mismos presets que antes; Rango pide fechas). */
const PERIOD_OPTIONS: { value: SalesReportPeriod; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
  { value: 'range', label: 'Rango' },
];

/** Números de la tira de KPIs (del resumen del API o, con vendedor elegido, de sus filas). */
interface SalesReportKpis {
  amount: number;
  orders: number;
  ticket: number | null;
  commission: number | null;
  rate: number | null;
  people: number;
}

/** Opción del filtro de vendedor/comisionado (sale de las filas cargadas). */
interface SellerOption {
  id: string;
  label: string;
}

@Component({
  selector: 'app-sales-report',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    EmptyStageComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
  ],
  templateUrl: './sales-report.component.html',
  styleUrl: './sales-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesReportComponent implements OnInit {
  readonly icons = { Download, Loader2 };
  readonly periodOptions = PERIOD_OPTIONS;

  // ---- Filtros (todo signal: la app es zoneless) ----
  readonly view = signal<SalesReportView>('sales');
  readonly datePreset = signal<SalesReportPeriod>('month');
  readonly customDateFrom = signal('');
  readonly customDateTo = signal('');
  readonly fiscalConfigurationId = signal('');
  readonly billingBranchId = signal('');
  /** Filtro local (no va al API): muestra solo las filas de esa persona. */
  readonly sellerId = signal('');

  readonly fiscalConfigurations = signal<FiscalConfiguration[]>([]);
  readonly branches = signal<Branch[]>([]);

  // ---- Datos del reporte ----
  readonly summary = signal<SalesReportSummary | null>(null);
  readonly goals = signal<SalesReportGoals | null>(null);
  readonly filtersApplied = signal<SalesReportFiltersApplied | null>(null);
  readonly viewLabel = signal('Ventas por vendedor');
  readonly rows = signal<SellerSalesRow[]>([]);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  readonly emptyParams = {
    icon_size: 28,
    row_gap: 12,
    width: 52,
    height: 52,
    wrapper_icon_circle: true,
  };

  readonly isCommissions = computed(() => this.view() === 'commissions');

  readonly rangeIncomplete = computed(
    () => this.datePreset() === 'range' && (!this.customDateFrom() || !this.customDateTo())
  );

  readonly subtitle = computed(() => {
    const viewLabel = this.viewLabel();
    const periodLabel = this.filtersApplied()?.period_label?.trim();
    if (viewLabel && periodLabel) {
      return `${viewLabel} · ${periodLabel}`;
    }
    return viewLabel || periodLabel || 'Zona Norte';
  });

  readonly personLabel = computed(() => (this.isCommissions() ? 'Comisionado' : 'Vendedor'));

  readonly peopleLabel = computed(
    () => this.summary()?.people_label?.trim() || (this.isCommissions() ? 'Comisionados' : 'Vendedores')
  );

  readonly sellerOptions = computed<SellerOption[]>(() => {
    const seen = new Map<string, string>();
    for (const row of this.rows()) {
      if (row.sellerId && !seen.has(row.sellerId)) {
        seen.set(row.sellerId, row.sellerDisplayName);
      }
    }
    return [...seen.entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
  });

  readonly visibleRows = computed(() => {
    const sellerId = this.sellerId();
    const rows = this.rows();
    return sellerId ? rows.filter((r) => r.sellerId === sellerId) : rows;
  });

  /** Totales de las filas visibles (renglón de totales de la tabla y KPIs con vendedor elegido). */
  readonly totals = computed(() => {
    const rows = this.visibleRows();
    const orders = rows.reduce((acc, r) => acc + (r.salesCount || 0), 0);
    const amount = rows.reduce((acc, r) => acc + (r.totalSold || 0), 0);
    const withCommission = rows.filter((r) => r.commissionAmount != null);
    const commission = withCommission.length
      ? withCommission.reduce((acc, r) => acc + (r.commissionAmount || 0), 0)
      : null;
    const people = new Set(rows.map((r) => r.sellerId)).size;
    return {
      orders,
      amount,
      commission,
      ticket: orders > 0 ? amount / orders : null,
      rate: this.sharedRate(rows),
      people,
    };
  });

  /**
   * KPIs sin duplicar: sin vendedor elegido se usa `summary` tal cual (mismo cálculo que
   * el backend y el Excel); con vendedor elegido se suman sus filas.
   */
  readonly kpis = computed<SalesReportKpis>(() => {
    const s = this.summary();
    if (!this.sellerId()) {
      return {
        amount: s?.total_amount ?? 0,
        orders: s?.total_sales_count ?? 0,
        ticket: s?.average_ticket ?? null,
        commission: s?.total_commission ?? null,
        rate: s?.commission_rate ?? this.filtersApplied()?.commission_rate ?? null,
        people: s?.people_count ?? s?.total_sellers ?? 0,
      };
    }
    const t = this.totals();
    return {
      amount: t.amount,
      orders: t.orders,
      ticket: t.ticket,
      commission: t.commission,
      rate: t.rate,
      people: t.people,
    };
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const k = this.kpis();
    const top = this.sellerId() ? null : this.summary()?.top ?? null;
    const selectedSeller = this.sellerOptions().find((o) => o.id === this.sellerId())?.label;
    const peopleMeta = selectedSeller
      ? selectedSeller
      : top
        ? `Líder: ${top.name}`
        : 'Sin ventas en el periodo';
    const peopleHint = top
      ? `Líder: ${top.name} · ${this.formatCurrency(top.amount)} · ${top.sales_count} órdenes`
      : null;

    const orders: StatStripItem = {
      key: 'orders',
      label: 'Órdenes',
      count: this.formatInt(k.orders),
      meta: this.isCommissions() ? 'Atribuidas a comisionados' : 'Registradas en el periodo',
      hint: 'Número de órdenes de venta del periodo con los filtros actuales.',
      clickable: false,
    };
    const people: StatStripItem = {
      key: 'people',
      label: this.peopleLabel(),
      count: this.formatInt(k.people),
      meta: peopleMeta,
      hint: peopleHint,
      clickable: false,
    };

    if (this.isCommissions()) {
      return [
        {
          key: 'base',
          label: 'Base de comisión',
          amount: this.formatCurrency(k.amount),
          meta: 'Ventas atribuidas (MXN)',
          hint: 'Suma de las órdenes atribuidas a cada comisionado. Sobre este monto se calcula la comisión.',
          clickable: false,
        },
        orders,
        {
          key: 'commission',
          label: 'Comisiones a pagar',
          amount: this.formatCurrency(k.commission),
          meta: k.rate != null ? `${this.formatRate(k.rate)} de la base` : 'Según Metas',
          hint: 'Comisión calculada con el % configurado en Metas.',
          tone: 'good',
          clickable: false,
        },
        people,
      ];
    }

    return [
      {
        key: 'amount',
        label: 'Ventas',
        amount: this.formatCurrency(k.amount),
        meta: 'Monto vendido (MXN)',
        hint: 'Suma de las órdenes del periodo, agrupadas por quien vendió.',
        clickable: false,
      },
      orders,
      {
        key: 'ticket',
        label: 'Ticket promedio',
        amount: this.formatCurrency(k.ticket),
        meta: 'Ventas ÷ órdenes',
        clickable: false,
      },
      people,
    ];
  });

  readonly selectedFiscalLabel = computed(() => {
    const id = this.fiscalConfigurationId();
    return id ? this.fiscalConfigurations().find((fc) => fc.id === id)?.razon_social ?? null : null;
  });

  readonly selectedBranchLabel = computed(() => {
    const id = this.billingBranchId();
    if (!id) return null;
    const branch = this.branches().find((b) => b.id === id);
    return branch ? this.branchLabel(branch) : null;
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    if (this.fiscalConfigurationId()) {
      chips.push({ key: 'fiscal', label: this.selectedFiscalLabel() || 'Razón social' });
    }
    if (this.billingBranchId()) {
      chips.push({ key: 'branch', label: this.selectedBranchLabel() || 'Sucursal' });
    }
    if (this.sellerId()) {
      const seller = this.sellerOptions().find((o) => o.id === this.sellerId());
      chips.push({ key: 'seller', label: seller?.label || this.personLabel() });
    }
    return chips;
  });

  readonly branchBars = computed<SalesReportSummaryBranch[]>(() => this.summary()?.branches ?? []);

  private readonly maxBranchAmount = computed(() =>
    Math.max(...this.branchBars().map((b) => b.amount || 0), 0)
  );

  readonly emptyTitle = computed(() => `Sin ${this.viewLabel().toLowerCase()} en este periodo.`);

  readonly emptySubtitle = computed(() =>
    this.billingBranchId() ? 'Prueba otro rango o todas las sucursales.' : 'Prueba otro rango.'
  );

  constructor(
    private salesReportService: SalesReportService,
    private fiscalConfigService: FiscalConfigurationService,
    private branchService: BranchService,
    private dialog: MatDialog,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.loadFiscalConfigurations();
    this.loadBranches();
    this.loadReport();
  }

  // ---- Filtros ----

  setView(view: SalesReportView): void {
    if (this.view() === view) {
      return;
    }
    this.view.set(view);
    this.loadReport();
  }

  setPeriod(preset: SalesReportPeriod): void {
    this.datePreset.set(preset);
    if (preset === 'range') {
      // Rango solo carga cuando tiene las dos fechas.
      if (!this.rangeIncomplete()) {
        this.loadReport();
      }
      return;
    }
    this.customDateFrom.set('');
    this.customDateTo.set('');
    this.loadReport();
  }

  onDateFromChange(value: string): void {
    this.customDateFrom.set(value || '');
    this.datePreset.set('range');
    this.loadReport();
  }

  onDateToChange(value: string): void {
    this.customDateTo.set(value || '');
    this.datePreset.set('range');
    this.loadReport();
  }

  onFiscalConfigChange(value: string): void {
    this.fiscalConfigurationId.set(value || '');
    // Cascada: cambiar razón social reinicia la sucursal.
    this.billingBranchId.set('');
    this.loadBranches(value || undefined);
    this.loadReport();
  }

  onBranchChange(value: string): void {
    this.billingBranchId.set(value || '');
    this.loadReport();
  }

  onSellerChange(value: string): void {
    this.sellerId.set(value || '');
  }

  clearFilter(key: string): void {
    if (key === 'fiscal') {
      this.onFiscalConfigChange('');
    } else if (key === 'branch') {
      this.onBranchChange('');
    } else if (key === 'seller') {
      this.sellerId.set('');
    }
  }

  clearAll(): void {
    const reload = !!this.fiscalConfigurationId() || !!this.billingBranchId();
    if (this.fiscalConfigurationId()) {
      this.fiscalConfigurationId.set('');
      this.loadBranches();
    }
    this.billingBranchId.set('');
    this.sellerId.set('');
    if (reload) {
      this.loadReport();
    }
  }

  onTryAnotherRange(): void {
    const to = this.startOfDay(new Date());
    const from = new Date(to);
    from.setDate(from.getDate() - 30);
    this.datePreset.set('range');
    this.customDateFrom.set(this.toInputDate(from));
    this.customDateTo.set(this.toInputDate(to));
    this.loadReport();
  }

  clearBranchFilter(): void {
    this.onBranchChange('');
  }

  // ---- Acciones ----

  openSellerOrders(row: SellerSalesRow): void {
    if (!row.sellerId || !row.billingBranchId || this.rangeIncomplete()) {
      return;
    }

    const query = this.currentQuery();
    this.dialog.open(SellerOrdersDialogComponent, {
      width: 'min(1120px, 95vw)',
      maxWidth: '95vw',
      panelClass: SELLER_ORDERS_DIALOG_PANEL,
      autoFocus: false,
      data: {
        view: this.view(),
        sellerId: row.sellerId,
        sellerDisplayName: row.sellerDisplayName,
        billingBranchId: row.billingBranchId,
        branchName: row.branchName || row.branchCode,
        period: query.period,
        fiscalConfigurationId: query.fiscal_configuration_id,
        dateFrom: query.date_from,
        dateTo: query.date_to,
        salesCount: row.salesCount,
      },
    });
  }

  downloadExcel(): void {
    if (this.rangeIncomplete() || this.exporting()) {
      return;
    }

    this.exporting.set(true);
    this.salesReportService.exportBySellerExcel(this.currentQuery()).subscribe({
      next: ({ blob, filename }) => {
        triggerBrowserDownload(blob, filename);
        this.exporting.set(false);
      },
      error: (err: Error) => {
        this.exporting.set(false);
        this.toast.error(err.message || 'No se pudo descargar el Excel');
      },
    });
  }

  loadReport(): void {
    if (this.rangeIncomplete()) {
      return;
    }

    this.loading.set(true);

    this.salesReportService.getBySeller(this.currentQuery()).subscribe({
      next: (res) => {
        if (res.view === 'sales' || res.view === 'commissions') {
          this.view.set(res.view);
        }
        this.summary.set(res.summary);
        this.goals.set(res.goals ?? null);
        this.filtersApplied.set(res.filters_applied ?? null);
        this.viewLabel.set(res.view_label?.trim() || this.defaultViewLabel(this.view()));
        const rows = (res.rows ?? []).map((r) => this.mapRow(r));
        this.rows.set(rows);
        // Si la persona elegida ya no aparece (otra vista, sucursal o periodo), se suelta el filtro.
        const sellerId = this.sellerId();
        if (sellerId && !rows.some((r) => r.sellerId === sellerId)) {
          this.sellerId.set('');
        }
        this.loading.set(false);
      },
      error: () => {
        this.summary.set(null);
        this.goals.set(null);
        this.filtersApplied.set(null);
        this.viewLabel.set(this.defaultViewLabel(this.view()));
        this.rows.set([]);
        this.loading.set(false);
      },
    });
  }

  // ---- Helpers de plantilla ----

  branchLabel(b: Branch): string {
    return b.display_name?.trim() || `${b.city} (${b.code})`;
  }

  branchBarWidth(branch: SalesReportSummaryBranch): number {
    const max = this.maxBranchAmount();
    if (max <= 0) {
      return 0;
    }
    return Math.min(100, Math.round(((branch.amount || 0) / max) * 10000) / 100);
  }

  formatCurrency(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(Number(value))) {
      return '—';
    }
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value));
  }

  formatInt(value: number | null | undefined): string {
    return new Intl.NumberFormat('es-MX').format(Number(value) || 0);
  }

  formatRate(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(Number(value))) {
      return '—';
    }
    return `${Math.round(Number(value) * 100) / 100}%`;
  }

  formatGoalValue(value: number, metricType: SalesGoalMetricType): string {
    if (metricType === 'sales_count') {
      return `${new Intl.NumberFormat('es-MX').format(value)} ventas`;
    }
    return this.formatCurrency(value);
  }

  formatProgressPct(value: number, withParens = false): string {
    const formatted = `${this.roundProgress(value)}%`;
    return withParens ? `(${formatted})` : formatted;
  }

  progressWidth(value: number): number {
    return Math.min(Math.max(this.roundProgress(value), 0), 100);
  }

  /** Tono de .lp-status para la meta en la tarjeta móvil. */
  goalTone(pct: number): 'good' | 'warn' | 'bad' {
    const color = this.progressColor(pct);
    return color === 'success' ? 'good' : color === 'warning' ? 'warn' : 'bad';
  }

  progressColor(pct: number): 'success' | 'warning' | 'danger' {
    const value = this.roundProgress(pct);
    if (value >= 70) return 'success';
    if (value >= 30) return 'warning';
    return 'danger';
  }

  // ---- Privados ----

  private currentQuery(): SalesReportQueryParams {
    const isRange = this.datePreset() === 'range';
    return {
      view: this.view(),
      period: this.datePreset(),
      fiscal_configuration_id: this.fiscalConfigurationId() || undefined,
      billing_branch_id: this.billingBranchId() || undefined,
      date_from: isRange ? this.customDateFrom() : undefined,
      date_to: isRange ? this.customDateTo() : undefined,
    };
  }

  /** % común de las filas; si cada persona tiene un % distinto se calcula el efectivo. */
  private sharedRate(rows: SellerSalesRow[]): number | null {
    const rates = [...new Set(rows.map((r) => r.commissionRatePct).filter((r): r is number => r != null))];
    if (rates.length === 1) {
      return rates[0];
    }
    if (rates.length > 1) {
      const amount = rows.reduce((acc, r) => acc + (r.totalSold || 0), 0);
      const commission = rows.reduce((acc, r) => acc + (r.commissionAmount || 0), 0);
      return amount > 0 ? (commission / amount) * 100 : null;
    }
    return null;
  }

  private defaultViewLabel(view: SalesReportView): string {
    return view === 'commissions' ? 'Comisiones por comisionado' : 'Ventas por vendedor';
  }

  private roundProgress(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.round(value * 100) / 100;
  }

  private toInputDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private startOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  private loadFiscalConfigurations(): void {
    this.fiscalConfigService.listFiscalConfigurations({ status: 'active', limit: 100 }).subscribe({
      next: (res) => this.fiscalConfigurations.set(res.data ?? []),
      error: () => this.fiscalConfigurations.set([]),
    });
  }

  private loadBranches(fiscalConfigId?: string): void {
    const request$ = fiscalConfigId
      ? this.branchService.getBranches(fiscalConfigId)
      : this.branchService.getAllBranches();

    request$.subscribe({
      next: (branches) => this.branches.set(branches ?? []),
      error: () => this.branches.set([]),
    });
  }

  private mapRow(r: SalesReportApiRow): SellerSalesRow {
    const posCode = r.seller_pos_user_code ?? null;
    const sellerName = r.seller_name?.trim() || 'Sin nombre';
    const sellerDisplayName =
      posCode != null && String(posCode).trim() !== '' ? `${sellerName} (${posCode})` : sellerName;

    const goal = r.goal;
    const hasGoal = !!goal?.has_goal;
    const initials =
      r.branch_initials?.trim() ||
      (r.branch_code || r.branch_name || '?')
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 2)
        .toUpperCase();

    return {
      billingBranchId: r.billing_branch_id,
      branchCode: r.branch_code,
      branchName: r.branch_name,
      branchInitials: initials || '—',
      sellerId: r.seller_id,
      sellerName,
      sellerPosUserCode: posCode,
      sellerDisplayName,
      salesCount: r.total_sales_count,
      averageTicket: r.average_ticket ?? null,
      commissionRatePct: r.commission_percentage ?? null,
      commissionAmount: r.commission_amount ?? null,
      totalSold: r.amount_sold,
      hasGoal,
      goalMetricType: hasGoal ? (goal?.metric_type ?? null) : null,
      goalTargetValue: hasGoal ? (goal?.target_value ?? null) : null,
      goalCurrentValue: hasGoal ? (goal?.current_value ?? null) : null,
      goalProgressPct: hasGoal ? (goal?.progress_percentage ?? null) : null,
    };
  }
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
