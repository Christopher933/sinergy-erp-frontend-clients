import { ChangeDetectionStrategy, Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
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
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Branch } from '../../../settings/models/branch.model';
import { CustomerSalesReportService } from '../../services/customer-sales-report.service';
import {
  CustomerSalesReportApiRow,
  CustomerSalesReportFiltersApplied,
  CustomerSalesReportPeriod,
  CustomerSalesReportQueryParams,
  CustomerSalesReportSummary,
  CustomerSalesReportSummaryBranch,
  CustomerSalesRow,
} from '../../models/customer-sales-report.model';

const DEFAULT_VIEW_LABEL = 'Top de clientes por sucursal / razón social (Ventas y total comprado)';

/** Mismos presets que el Reporte de ventas; Rango pide fechas. */
const PERIOD_OPTIONS: { value: CustomerSalesReportPeriod; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
  { value: 'range', label: 'Rango' },
];

@Component({
  selector: 'app-customer-sales-report',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    EmptyStageComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
  ],
  templateUrl: './customer-sales-report.component.html',
  styleUrl: './customer-sales-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerSalesReportComponent implements OnInit {
  readonly icons = { Download, Loader2 };
  readonly periodOptions = PERIOD_OPTIONS;

  // ---- Filtros (signals: la app es zoneless) ----
  readonly datePreset = signal<CustomerSalesReportPeriod>('month');
  readonly customDateFrom = signal('');
  readonly customDateTo = signal('');
  readonly fiscalConfigurationId = signal('');
  readonly billingBranchId = signal('');

  readonly fiscalConfigurations = signal<FiscalConfiguration[]>([]);
  readonly branches = signal<Branch[]>([]);

  // ---- Datos ----
  readonly summary = signal<CustomerSalesReportSummary | null>(null);
  readonly filtersApplied = signal<CustomerSalesReportFiltersApplied | null>(null);
  readonly viewLabel = signal(DEFAULT_VIEW_LABEL);
  readonly rows = signal<CustomerSalesRow[]>([]);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  readonly emptyParams = {
    icon_size: 28,
    row_gap: 12,
    width: 52,
    height: 52,
    wrapper_icon_circle: true,
  };

  readonly rangeIncomplete = computed(
    () => this.datePreset() === 'range' && (!this.customDateFrom() || !this.customDateTo())
  );

  readonly subtitle = computed(() => {
    const viewLabel = this.viewLabel();
    const periodLabel = this.filtersApplied()?.period_label?.trim();
    if (viewLabel && periodLabel) {
      return `${viewLabel} · ${periodLabel}`;
    }
    return viewLabel || periodLabel || 'Reporte de ventas clientes';
  });

  /** Cuatro cards, una pregunta cada una: cuántos clientes, cuántas órdenes, cuánto y ticket. */
  readonly stats = computed<StatStripItem[]>(() => {
    const s = this.summary();
    const top = s?.top ?? null;
    return [
      {
        key: 'customers',
        label: 'Clientes',
        count: this.formatInt(s?.customers_count ?? 0),
        meta: top ? `Líder: ${top.name}` : 'Sin compras en el periodo',
        hint: top
          ? `Líder: ${top.name} · ${this.formatCurrency(top.amount)} · ${top.sales_count} órdenes`
          : null,
        clickable: false,
      },
      {
        key: 'orders',
        label: 'Órdenes',
        count: this.formatInt(s?.total_sales_count ?? 0),
        meta: 'Registradas en el periodo',
        clickable: false,
      },
      {
        key: 'amount',
        label: 'Total comprado',
        amount: this.formatCurrency(s?.total_amount ?? 0),
        meta: 'Monto (MXN)',
        clickable: false,
      },
      {
        key: 'ticket',
        label: 'Ticket promedio',
        amount: this.formatCurrency(s?.average_ticket ?? 0),
        meta: 'Total ÷ órdenes',
        clickable: false,
      },
    ];
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const fiscalId = this.fiscalConfigurationId();
    if (fiscalId) {
      const fc = this.fiscalConfigurations().find((f) => f.id === fiscalId);
      chips.push({ key: 'fiscal', label: fc?.razon_social || 'Razón social' });
    }
    const branchId = this.billingBranchId();
    if (branchId) {
      const branch = this.branches().find((b) => b.id === branchId);
      chips.push({ key: 'branch', label: branch ? this.branchLabel(branch) : 'Sucursal' });
    }
    return chips;
  });

  readonly branchBars = computed<CustomerSalesReportSummaryBranch[]>(() => this.summary()?.branches ?? []);

  private readonly maxBranchAmount = computed(() =>
    Math.max(...this.branchBars().map((b) => b.amount || 0), 0)
  );

  readonly emptyTitle = 'Sin top de clientes en este periodo.';

  readonly emptySubtitle = computed(() =>
    this.billingBranchId() ? 'Prueba otro rango o todas las sucursales.' : 'Prueba otro rango.'
  );

  constructor(
    private customerSalesReportService: CustomerSalesReportService,
    private fiscalConfigService: FiscalConfigurationService,
    private branchService: BranchService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.loadFiscalConfigurations();
    this.loadBranches();
    this.loadReport();
  }

  // ---- Filtros ----

  setPeriod(preset: CustomerSalesReportPeriod): void {
    this.datePreset.set(preset);
    if (preset === 'range') {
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

  clearFilter(key: string): void {
    if (key === 'fiscal') {
      this.onFiscalConfigChange('');
    } else if (key === 'branch') {
      this.onBranchChange('');
    }
  }

  clearAll(): void {
    if (this.fiscalConfigurationId()) {
      this.onFiscalConfigChange('');
    } else {
      this.onBranchChange('');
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

  downloadExcel(): void {
    if (this.rangeIncomplete() || this.exporting()) {
      return;
    }

    this.exporting.set(true);
    this.customerSalesReportService.exportExcel(this.currentQuery()).subscribe({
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

    this.customerSalesReportService.getTopCustomers(this.currentQuery()).subscribe({
      next: (res) => {
        this.summary.set(res.summary);
        this.filtersApplied.set(res.filters_applied ?? null);
        this.viewLabel.set(res.view_label?.trim() || DEFAULT_VIEW_LABEL);
        this.rows.set((res.rows ?? []).map((r) => this.mapRow(r)));
        this.loading.set(false);
      },
      error: () => {
        this.summary.set(null);
        this.filtersApplied.set(null);
        this.rows.set([]);
        this.loading.set(false);
      },
    });
  }

  // ---- Helpers de plantilla ----

  branchLabel(b: Branch): string {
    return b.display_name?.trim() || `${b.city} (${b.code})`;
  }

  branchBarWidth(branch: CustomerSalesReportSummaryBranch): number {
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

  // ---- Privados ----

  private currentQuery(): CustomerSalesReportQueryParams {
    const isRange = this.datePreset() === 'range';
    return {
      period: this.datePreset(),
      fiscal_configuration_id: this.fiscalConfigurationId() || undefined,
      billing_branch_id: this.billingBranchId() || undefined,
      date_from: isRange ? this.customDateFrom() : undefined,
      date_to: isRange ? this.customDateTo() : undefined,
    };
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

  private mapRow(r: CustomerSalesReportApiRow): CustomerSalesRow {
    const name = r.customer_name?.trim() || 'Cliente';

    return {
      rank: r.rank,
      customerId: r.customer_id,
      customerName: name,
      customerRfc: r.customer_rfc?.trim() || null,
      salesCount: r.total_sales_count,
      totalPurchased: r.total_purchased,
      averageTicket: r.average_ticket ?? null,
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
