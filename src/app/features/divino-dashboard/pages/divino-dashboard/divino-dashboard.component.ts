import { Component, inject, OnInit, signal, TemplateRef, ViewChild, computed } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { divinoSuiteBrand } from '../../../../core/config/organizations.constants';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ChartModule } from 'primeng/chart';
import {
  LucideAngularModule,
  Info,
  Loader2,
} from 'lucide-angular';
import { forkJoin } from 'rxjs';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { PolluxErrorStateComponent } from '../../../../core/components/pollux-error-state/pollux-error-state.component';
import { IDatatableConfig } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { DivinoDashboardService } from '../../services/divino-dashboard.service';
import { CustomerGroupFetchService } from '../../../customers/services/customer-group-fetch.service';
import {
  DashboardFilterMode,
  DashboardKpis,
  DashboardQueryParams,
  LeadOriginRow,
  RevenueSeriesPeriod,
  SaleMixRow,
  SellerRow,
  YearlyBreakdownRow,
} from '../../models/divino-dashboard.model';
import { DivinoSaleMixDialogComponent } from '../../components/sale-mix-dialog/sale-mix-dialog.component';

interface KpiCard {
  key: string;
  label: string;
  format: 'currency' | 'number' | 'area' | 'percent' | 'combo' | 'cashFin';
  valueKey?: keyof DashboardKpis;
  valueKey2?: keyof DashboardKpis;
  semantic?: 'diffPct';
}

interface KpiBand {
  key: string;
  label: string;
  cards: KpiCard[];
}

/** Aviso cuando el periodo por defecto no es el mes en curso. */
interface PeriodNote {
  shownLabel: string;
  currentLabel: string;
  currentMonthName: string;
  reason: 'early' | 'empty';
}

/** Días iniciales del mes en los que se muestra por defecto el mes anterior. */
const EARLY_MONTH_DAYS = 7;

const MONTH_LABELS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

@Component({
  selector: 'app-divino-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ChartModule,
    LucideAngularModule,
    DatatableWrapperComponent,
    PolluxErrorStateComponent,
  ],
  templateUrl: './divino-dashboard.component.html',
  styleUrl: './divino-dashboard.component.scss',
})
export class DivinoDashboardComponent implements OnInit {
  /** Nombre del proyecto según la organización (la copia no dice "Divino"). */
  readonly brand = divinoSuiteBrand(inject(AuthService).user_info?.tenant_id);

  @ViewChild('sellersTemplate') sellersTemplate!: TemplateRef<unknown>;

  readonly icons = { Info, Loader2 };

  readonly monthOptions = MONTH_LABELS.map((label, i) => ({ value: i + 1, label }));
  readonly yearOptions = this.buildYearOptions();
  readonly periodTabs: { label: string; value: RevenueSeriesPeriod }[] = [
    { label: 'M', value: 'monthly' },
    { label: 'Q', value: 'quarterly' },
    { label: 'S', value: 'semiannual' },
    { label: 'A', value: 'annual' },
  ];

  readonly kpiBands: KpiBand[] = [
    {
      key: 'sales',
      label: 'Ventas',
      cards: [
        { key: 'total_amount', label: 'Total vendido', format: 'currency', valueKey: 'total_sold_amount' },
        { key: 'lots', label: 'Lotes vendidos', format: 'number', valueKey: 'lots_sold' },
        { key: 'total_m2', label: 'm² vendidos', format: 'area', valueKey: 'total_sold_m2' },
        { key: 'avg_m2', label: 'Precio promedio $/m²', format: 'currency', valueKey: 'avg_price_per_m2' },
        { key: 'minmax', label: 'Mín / Máx $/m²', format: 'combo', valueKey: 'min_price_per_m2', valueKey2: 'max_price_per_m2' },
      ],
    },
    {
      key: 'prices',
      label: 'Precios',
      cards: [
        { key: 'avg_list', label: 'Precio lista promedio', format: 'currency', valueKey: 'avg_list_price' },
        { key: 'avg_close', label: 'Precio cierre promedio', format: 'currency', valueKey: 'avg_close_price' },
        { key: 'diff_amount', label: 'Diferencia lista vs cierre', format: 'currency', valueKey: 'list_vs_close_diff_amount', semantic: 'diffPct' },
        { key: 'diff_pct', label: 'Diferencia (%)', format: 'percent', valueKey: 'list_vs_close_diff_pct', semantic: 'diffPct' },
      ],
    },
    {
      key: 'financing',
      label: 'Financiamiento',
      cards: [
        { key: 'cash_fin', label: 'Tipo de venta', format: 'cashFin' },
        { key: 'avg_dp', label: 'Enganche promedio', format: 'currency', valueKey: 'avg_down_payment' },
        { key: 'avg_monthly', label: 'Mensualidad promedio', format: 'currency', valueKey: 'avg_monthly_payment' },
      ],
    },
  ];

  filterMode = signal<DashboardFilterMode>('month');
  selectedYear = new Date().getFullYear();
  selectedMonth = new Date().getMonth() + 1;
  /** Aviso del periodo elegido automáticamente; se oculta en cuanto el usuario cambia el periodo. */
  periodNote = signal<PeriodNote | null>(null);
  /** true solo durante la primera carga automática del mes en curso (permite un único retroceso si no hay ventas). */
  private autoProbeCurrentMonth = false;
  selectedProjectId = '';
  projectGroups: { id: string; name: string }[] = [];
  revenuePeriod = signal<RevenueSeriesPeriod>('monthly');

  loading = signal(false);
  error = signal<string | null>(null);
  kpis = signal<DashboardKpis | null>(null);
  saleMix = signal<SaleMixRow[]>([]);
  /** Moneda de los montos: la de los contratos/lotes vendidos (Divino vende en USD). Si el
   *  periodo no trae ventas, USD (moneda por defecto de los lotes). */
  readonly currency = computed(() => {
    const codes = new Set(
      this.saleMix().map((row) => (row.currency || 'USD').toString().trim().toUpperCase()),
    );
    return codes.size === 1 ? [...codes][0] : 'USD';
  });
  yearlyBreakdown = signal<YearlyBreakdownRow[]>([]);
  leadOrigins = signal<LeadOriginRow[]>([]);

  revenueChartData = signal<any>(null);
  trendChartData = signal<any>(null);
  originChartData = signal<any>(null);
  chartOptions = signal<any>(null);
  trendChartOptions = signal<any>(null);
  originChartOptions = signal<any>(null);

  readonly isAllTime = computed(() => this.filterMode() === 'all_time');

  tableConfig = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Vendedor', prop: 'seller_name', sortable: true, canAutoResize: false, width: 220 },
      { name: 'Lotes', prop: 'lots_sold', sortable: true, canAutoResize: false, width: 90 },
      { name: 'Revenue', prop: 'revenue', sortable: true, canAutoResize: false, width: 140 },
      { name: 'm²', prop: 'm2_sold', sortable: true, canAutoResize: false, width: 100 },
      { name: 'Tours', prop: 'tours_count', sortable: true, canAutoResize: false, width: 90 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 100,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin datos', subtitle: 'No hay ventas por vendedor en este periodo' },
    columnMode: 'force',
    reorderable: false,
  });

  periodLabel = computed(() => {
    if (this.filterMode() === 'all_time') {
      return 'Histórico completo';
    }
    if (this.filterMode() === 'month') {
      const m = this.monthOptions.find((o) => o.value === this.selectedMonth);
      return `${m?.label ?? ''} ${this.selectedYear}`;
    }
    return `Año ${this.selectedYear}`;
  });

  revenueChartSubtitle = computed(() =>
    this.isAllTime()
      ? 'Ingresos y lotes por año (histórico)'
      : 'Ingresos y lotes vendidos por periodo',
  );

  constructor(
    private dashboardService: DivinoDashboardService,
    private groupFetchService: CustomerGroupFetchService,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.initChartOptions();
    this.groupFetchService.fetchGroups().subscribe({
      next: (groups) => {
        this.projectGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name, 'es'));
      },
      error: () => {
        this.projectGroups = [];
      },
    });
    this.applyDefaultPeriod();
    this.loadDashboard();
  }

  setFilterMode(mode: DashboardFilterMode): void {
    if (this.filterMode() === mode) return;
    this.clearAutoPeriod();
    this.filterMode.set(mode);
    this.loadDashboard();
  }

  onYearChange(): void {
    this.clearAutoPeriod();
    this.loadDashboard();
  }

  onMonthChange(): void {
    this.clearAutoPeriod();
    this.loadDashboard();
  }

  onProjectChange(): void {
    // Cambiar de proyecto no cambia el periodo: se conserva el aviso, pero ya no se retrocede de mes.
    this.autoProbeCurrentMonth = false;
    this.loadDashboard();
  }

  /** Acción del aviso: volver al mes en curso. */
  showCurrentMonth(): void {
    const now = new Date();
    this.clearAutoPeriod();
    this.filterMode.set('month');
    this.selectedYear = now.getFullYear();
    this.selectedMonth = now.getMonth() + 1;
    this.loadDashboard();
  }

  /**
   * Periodo inicial: al inicio del mes (día <= EARLY_MONTH_DAYS) se muestra el mes anterior.
   * En otro caso se muestra el mes en curso y, si la primera respuesta llega sin ventas,
   * se retrocede una sola vez al mes anterior (ver loadDashboard).
   */
  private applyDefaultPeriod(): void {
    const now = new Date();
    this.filterMode.set('month');
    this.selectedYear = now.getFullYear();
    this.selectedMonth = now.getMonth() + 1;
    if (now.getDate() <= EARLY_MONTH_DAYS) {
      this.shiftToPreviousMonth('early');
    } else {
      this.autoProbeCurrentMonth = true;
    }
  }

  private shiftToPreviousMonth(reason: PeriodNote['reason']): void {
    const currentMonthName = (MONTH_LABELS[this.selectedMonth - 1] ?? '').toLowerCase();
    const currentLabel = this.monthYearLabel(this.selectedMonth, this.selectedYear);
    if (this.selectedMonth === 1) {
      this.selectedMonth = 12;
      this.selectedYear -= 1;
    } else {
      this.selectedMonth -= 1;
    }
    this.periodNote.set({
      shownLabel: this.monthYearLabel(this.selectedMonth, this.selectedYear),
      currentLabel,
      currentMonthName,
      reason,
    });
  }

  private clearAutoPeriod(): void {
    this.autoProbeCurrentMonth = false;
    this.periodNote.set(null);
  }

  private monthYearLabel(month: number, year: number): string {
    return `${(MONTH_LABELS[month - 1] ?? '').toLowerCase()} ${year}`;
  }

  setRevenuePeriod(period: RevenueSeriesPeriod): void {
    if (this.isAllTime() || this.revenuePeriod() === period) return;
    this.revenuePeriod.set(period);
    this.loadRevenueSeries();
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.error.set(null);

    const params = this.buildQueryParams();
    const isAutoProbe = this.autoProbeCurrentMonth;

    forkJoin({
      summary: this.dashboardService.getSummary(params),
      sellers: this.dashboardService.getSellers(params),
      leadOrigins: this.dashboardService.getLeadOrigins(params),
      revenue: this.dashboardService.getRevenueSeries(this.buildRevenueParams()),
    }).subscribe({
      next: ({ summary, sellers, leadOrigins, revenue }) => {
        // Retroceso único: el mes en curso llegó sin ventas en la carga inicial automática.
        if (isAutoProbe && this.autoProbeCurrentMonth) {
          this.autoProbeCurrentMonth = false;
          if ((summary.kpis?.lots_sold ?? 0) === 0) {
            this.shiftToPreviousMonth('empty');
            this.loadDashboard();
            return;
          }
        }
        this.kpis.set(summary.kpis);
        this.saleMix.set(summary.sale_mix ?? []);
        const breakdown = [...(summary.yearly_breakdown ?? [])].sort((a, b) => a.year - b.year);
        this.yearlyBreakdown.set(breakdown);
        this.updateSellersTable(sellers.rows);
        this.leadOrigins.set(leadOrigins.rows);
        this.updateOriginChart(leadOrigins.rows);
        this.updateRevenueChart(revenue.series);
        if (this.isAllTime()) {
          this.updateTrendChart(breakdown);
        } else {
          this.trendChartData.set(null);
        }
        this.loading.set(false);
      },
      error: (err) => {
        if (isAutoProbe) this.autoProbeCurrentMonth = false;
        this.loading.set(false);
        this.kpis.set(null);
        this.saleMix.set([]);
        this.yearlyBreakdown.set([]);
        this.leadOrigins.set([]);
        this.updateSellersTable([]);
        this.revenueChartData.set(null);
        this.trendChartData.set(null);
        this.originChartData.set(null);
        const msg = err.status === 403
          ? 'El dashboard no está habilitado para tu cuenta.'
          : 'No se pudieron cargar los datos del dashboard.';
        this.error.set(msg);
      },
    });
  }

  private loadRevenueSeries(): void {
    this.dashboardService.getRevenueSeries(this.buildRevenueParams()).subscribe({
      next: (res) => this.updateRevenueChart(res.series),
      error: () => this.revenueChartData.set(null),
    });
  }

  private buildQueryParams(): DashboardQueryParams {
    const group_id = this.selectedProjectId || undefined;
    if (this.filterMode() === 'all_time') {
      return { scope: 'all_time', group_id };
    }
    const year = this.selectedYear;
    if (this.filterMode() === 'month') {
      return { scope: 'period', year, month: this.selectedMonth, group_id };
    }
    return { scope: 'period', year, group_id };
  }

  private buildRevenueParams(): DashboardQueryParams {
    const base = this.buildQueryParams();
    if (base.scope === 'all_time') {
      return base;
    }
    return { ...base, period: this.revenuePeriod() };
  }

  private updateSellersTable(rows: SellerRow[]): void {
    const mapped = rows.map((r) => ({
      ...r,
      seller_name: r.seller_name || 'Sin vendedor',
    }));
    this.tableConfig.update((c) => ({
      ...c,
      rows: mapped,
      totalResults: mapped.length,
      loading: false,
    }));
  }

  private updateRevenueChart(series: { bucket: string; revenue: number; lots_sold: number }[]): void {
    if (!series?.length) {
      this.revenueChartData.set(null);
      return;
    }

    const gradient = '#6366f1';
    this.revenueChartData.set({
      labels: series.map((s) => s.bucket),
      datasets: [
        {
          label: `Revenue (${this.currency()})`,
          data: series.map((s) => s.revenue),
          backgroundColor: 'rgba(99, 102, 241, 0.85)',
          borderColor: gradient,
          borderWidth: 0,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y',
        },
        {
          label: 'Lotes',
          data: series.map((s) => s.lots_sold),
          type: 'line',
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2,
          pointRadius: 2.5,
          pointBackgroundColor: '#10b981',
          tension: 0.35,
          yAxisID: 'y1',
        },
      ],
    });
  }

  private updateTrendChart(rows: YearlyBreakdownRow[]): void {
    if (!rows?.length) {
      this.trendChartData.set(null);
      return;
    }

    this.trendChartData.set({
      labels: rows.map((r) => String(r.year)),
      datasets: [
        {
          label: 'Total vendido',
          data: rows.map((r) => r.total_sold_amount),
          backgroundColor: 'rgba(99, 102, 241, 0.75)',
          borderRadius: 4,
          yAxisID: 'y',
        },
        {
          label: 'Lotes',
          data: rows.map((r) => r.lots_sold),
          type: 'line',
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          borderWidth: 2,
          pointRadius: 2.5,
          tension: 0.3,
          yAxisID: 'y1',
        },
      ],
    });
  }

  private updateOriginChart(rows: LeadOriginRow[]): void {
    if (!rows?.length) {
      this.originChartData.set(null);
      return;
    }

    const palette = [
      '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981',
      '#06b6d4', '#ef4444', '#84cc16', '#f97316', '#64748b',
    ];

    this.originChartData.set({
      labels: rows.map((r) => r.origin),
      datasets: [
        {
          data: rows.map((r) => r.revenue),
          backgroundColor: rows.map((_, i) => palette[i % palette.length]),
          hoverOffset: 4,
          borderWidth: 0,
        },
      ],
    });
  }

  private initChartOptions(): void {
    this.chartOptions.set({
      responsive: true,
      animation: this.chartAnimation(),
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label: (ctx: any) => {
              if (ctx.datasetIndex === 0) {
                return ` ${this.formatCurrency(ctx.parsed.y)}`;
              }
              return ` ${ctx.parsed.y} lotes`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 11 }, color: '#64748b' },
        },
        y: {
          position: 'left',
          grid: { color: 'rgba(148, 163, 184, 0.15)' },
          ticks: {
            color: '#64748b',
            callback: (v: number) => this.formatCompactCurrency(v),
          },
        },
        y1: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: '#10b981', stepSize: 1 },
        },
      },
    });

    this.originChartOptions.set({
      responsive: true,
      animation: this.chartAnimation(),
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'right',
          labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 10, font: { size: 11 } },
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label: (ctx: any) => {
              const row = this.leadOrigins()[ctx.dataIndex];
              if (!row) return '';
              return [
                ` Revenue: ${this.formatCurrency(row.revenue)}`,
                ` Ventas: ${row.count}`,
                ` ${row.pct_of_sales.toFixed(1)}% del total`,
              ];
            },
          },
        },
      },
    });

    this.trendChartOptions.set({
      responsive: true,
      animation: this.chartAnimation(),
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 10, font: { size: 11 } },
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label: (ctx: any) => {
              if (ctx.datasetIndex === 0) {
                return ` Total: ${this.formatCurrency(ctx.parsed.y)}`;
              }
              return ` Lotes: ${ctx.parsed.y}`;
            },
            afterBody: (items: any[]) => {
              const row = this.yearlyBreakdown()[items[0]?.dataIndex];
              if (!row) return [];
              return [
                `m²: ${this.formatNumber(row.total_sold_m2)}`,
                `$/m² prom.: ${this.formatCurrency(row.avg_price_per_m2)}`,
                `Lista prom.: ${this.formatCurrency(row.avg_list_price)}`,
                `Cierre prom.: ${this.formatCurrency(row.avg_close_price)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#64748b' } },
        y: {
          position: 'left',
          grid: { color: 'rgba(148, 163, 184, 0.12)' },
          ticks: { color: '#64748b', callback: (v: number) => this.formatCompactCurrency(v) },
        },
        y1: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: '#10b981', stepSize: 1 },
        },
      },
    });
  }

  openSaleMix(card: KpiCard): void {
    if (card.key !== 'cash_fin' || this.loading()) return;
    this.dialog.open(DivinoSaleMixDialogComponent, {
      width: '1040px',
      maxWidth: '96vw',
      maxHeight: '88vh',
      autoFocus: false,
      panelClass: 'sale-mix-dialog-panel',
      data: {
        periodLabel: this.periodLabel(),
        rows: this.saleMix(),
      },
    });
  }

  getKpiValue(card: KpiCard): string {
    const k = this.kpis();
    if (!k) return '—';

    if (card.format === 'combo' && card.valueKey && card.valueKey2) {
      return `${this.formatCurrency(k[card.valueKey])} / ${this.formatCurrency(k[card.valueKey2])}`;
    }

    if (card.format === 'cashFin') {
      const mix = this.saleKindCounts(k);
      return `${mix.cash} · ${mix.installments} · ${mix.financing}`;
    }

    if (!card.valueKey) return '—';
    const val = k[card.valueKey];

    switch (card.format) {
      case 'currency':
        return this.formatCurrency(val as number);
      case 'area':
        return `${this.formatNumber(val as number)} m²`;
      case 'percent':
        return `${(val as number).toFixed(2)}%`;
      default:
        return String(val ?? '—');
    }
  }

  getKpiSubtext(card: KpiCard): string | null {
    const k = this.kpis();
    if (!k) return null;

    if (card.format === 'cashFin') {
      return 'Pago de contado · Contado en parcialidades · Financiamiento';
    }
    return null;
  }

  /** Conteo por tipo de venta; si el API aún no manda el desglose, todo el contado cuenta como pago de contado. */
  private saleKindCounts(k: DashboardKpis): { cash: number; installments: number; financing: number } {
    const installments = Number(k.cash_installments_count ?? 0);
    return {
      cash: Number(k.cash_single_count ?? Math.max(0, k.cash_count - installments)),
      installments,
      financing: Number(k.financing_count ?? k.financed_count),
    };
  }

  isDiffPositive(card: KpiCard): boolean | null {
    if (card.semantic !== 'diffPct') return null;
    const k = this.kpis();
    if (!k) return null;
    const v = k.list_vs_close_diff_pct;
    if (!v) return null;
    return v > 0;
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: this.currency(),
      // "$" en vez de "USD": la moneda ya se indica en el subtítulo y en la gráfica.
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value ?? 0);
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value ?? 0);
  }

  private formatCompactCurrency(value: number): string {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
    return `$${value}`;
  }

  /** Animación breve de Chart.js; desactivada si el usuario prefiere menos movimiento. */
  private chartAnimation(): false | { duration: number } {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return reduce ? false : { duration: 250 };
  }

  private buildYearOptions(): number[] {
    const current = new Date().getFullYear();
    return Array.from({ length: 8 }, (_, i) => current - i);
  }
}
