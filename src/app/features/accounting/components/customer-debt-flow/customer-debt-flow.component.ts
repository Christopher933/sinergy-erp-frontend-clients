import { OrderTicketButtonComponent } from '../../../../core/components/order-ticket-button/order-ticket-button.component';
import { Component, Input, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import {
  ReportPeriod,
  ReportPeriodSelectorComponent,
} from '../../../../core/components/report-period-selector/report-period-selector.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { PaginationComponent } from '../../../../core/components/pagination/pagination.component';
import {
  FilterChip,
  FilterChipsComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { BackButtonComponent } from '../../../rbac-tenant-ui/components/back-button/back-button.component';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { InventoryService } from '../../../inventory/services/inventory.service';
import { InventoryLocationFiscal } from '../../../inventory/models/inventory-location.model';
import { CustomerDebtFlowService } from '../../services/customer-debt-flow.service';
import {
  debtPeriodFromQuery,
  debtViewFromQuery,
  pageFromQuery,
  replaceQuery,
} from '../../utils/accounting-view-query.util';
import {
  DebtAgingRow,
  DebtAgingTotals,
  DebtCurrency,
  DebtFlowPeriod,
  DebtFlowQueryParams,
  DebtFlowView,
  DebtLedgerRow,
  DebtMovementType,
} from '../../models/customer-debt-flow.model';

const MEXICO_TIME_ZONE = 'America/Tijuana';

function isCalendarDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function formatCalendarDay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return value;
  const label = MONTHS[Number(match[2]) - 1];
  return label ? `${label} ${Number(match[3])} ${match[1].slice(-2)}` : value;
}

function mexicoParts(value: string): { day: string; time: string } | null {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: MEXICO_TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(parsed);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const month = MONTHS[Number(pick('month')) - 1] ?? pick('month');
  const minute = pick('minute').padStart(2, '0');
  const period = pick('dayPeriod').toLowerCase().startsWith('p') ? 'p.m.' : 'a.m.';
  return {
    day: `${month} ${Number(pick('day'))} ${pick('year').slice(-2)}`,
    time: `${Number(pick('hour'))}:${minute} ${period}`,
  };
}

/** Fechas con el formato de la app: "Aug 3 26" (equivale a 'MMM d yy'). */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Ayuda del reporte (antes era un párrafo fijo; ahora va en el tooltip de la nota). */
const DEBT_HELP =
  'Cada orden conserva su moneda. Pesos y dólares no se suman. ' +
  'Antigüedad al corte del periodo. Flujo: saldo de cada OV y abonos del rango.';

@Component({
  selector: 'app-customer-debt-flow',
  standalone: true,
  imports: [OrderTicketButtonComponent, 
    CommonModule,
    FormsModule,
    ReportPeriodSelectorComponent,
    EmptyStageComponent,
    BackButtonComponent,
    PaginationComponent,
    StatStripComponent,
    FilterChipsComponent,
  ],
  templateUrl: './customer-debt-flow.component.html',
  styleUrl: './customer-debt-flow.component.scss',
})
export class CustomerDebtFlowComponent implements OnInit {
  /** Dentro de Caja y cuentas: sin título ni botón de volver. */
  @Input() embedded = false;
  view: DebtFlowView = 'aging';
  datePreset: DebtFlowPeriod = 'month';
  customDateFrom = '';
  customDateTo = '';
  fiscalConfigurationId = '';
  customerId: number | null = null;
  customerName = '';
  search = '';
  page = 1;
  limit = 50;

  locations = signal<InventoryLocationFiscal[]>([]);
  aging = signal<DebtAgingRow[]>([]);
  agingTotals = signal<DebtAgingTotals | null>(null);
  ledger = signal<DebtLedgerRow[]>([]);
  periodLabel = signal('');
  total = signal(0);
  loading = signal(false);
  exporting = signal(false);

  readonly emptyParams = {
    icon_size: 28,
    row_gap: 12,
    width: 52,
    height: 52,
    wrapper_icon_circle: true,
  };
  readonly pageSizeOptions = [25, 50, 100];
  readonly helpText = DEBT_HELP;

  /** Tira de stats compacta (solo en Antigüedad, con los totales que ya manda el API). */
  readonly agingStats = computed<StatStripItem[]>(() => {
    const totals = this.agingTotals();
    if (!totals) return [];
    return [
      {
        key: 'customers',
        label: 'Clientes',
        count: totals.customer_count,
        meta: `${this.orderCountLabel(totals.open_order_count)} abiertas`,
        clickable: false,
      },
      this.currencyStat(totals, 'MXN'),
      this.currencyStat(totals, 'USD'),
    ];
  });

  constructor(
    private inventoryService: InventoryService,
    private debtFlowService: CustomerDebtFlowService,
    private dialog: MatDialog,
    private router: Router,
    private route: ActivatedRoute,
    private toast: ToastService,
  ) {}

  ngOnInit(): void {
    this.readViewFromUrl();
    this.inventoryService.getLocations().subscribe({
      next: (data) => {
        const list = data ?? [];
        this.locations.set(list);
        this.applyLocationFromQuery();
        this.loadReport();
      },
      error: () => {
        this.locations.set([]);
        this.loadReport();
      },
    });
  }

  get rangeIncomplete(): boolean {
    return this.datePreset === 'range' && (!this.customDateFrom || !this.customDateTo);
  }

  get fiscalRequired(): boolean {
    return !this.fiscalConfigurationId;
  }

  get subtitle(): string {
    const viewLabel = this.view === 'ledger' ? 'Flujo de cargos y abonos' : 'Antigüedad de saldos';
    const period = this.periodLabel().trim();
    return period ? `${viewLabel} · ${period}` : viewLabel;
  }

  goBack(): void {
    this.router.navigate(['/accounting'], { queryParamsHandling: 'preserve' });
  }

  setView(view: DebtFlowView): void {
    if (this.view === view) return;
    this.view = view;
    this.resetPageAndLoad();
  }

  onPeriodChange(period: ReportPeriod): void {
    this.datePreset = period;
    if (period !== 'range') {
      this.customDateFrom = '';
      this.customDateTo = '';
      this.resetPageAndLoad();
      return;
    }
    this.rememberView();
  }

  onRangeChange(range: { dateFrom: string; dateTo: string }): void {
    this.customDateFrom = range.dateFrom;
    this.customDateTo = range.dateTo;
    if (!this.rangeIncomplete) this.resetPageAndLoad();
  }

  onFiscalChange(): void {
    this.persistDebtFilters();
    this.clearCustomerFilter(false);
    this.resetPageAndLoad();
  }

  onSearchDraft(value: string): void {
    this.search = value;
    this.rememberView();
  }

  onSearch(): void {
    this.resetPageAndLoad();
  }

  refresh(): void {
    this.loadReport();
  }

  openCustomerFlow(row: DebtAgingRow): void {
    this.customerId = row.customer_id;
    this.customerName = row.customer_name;
    this.view = 'ledger';
    this.resetPageAndLoad();
  }

  clearCustomerFilter(reload = true): void {
    this.customerId = null;
    this.customerName = '';
    if (reload) this.resetPageAndLoad();
  }

  onPageChange(event: { page?: number; limit?: number }): void {
    if (event.limit != null && event.limit !== this.limit) {
      this.limit = event.limit;
      this.page = 1;
    } else if (event.page != null) {
      this.page = event.page;
    }
    this.loadReport();
  }

  openOrder(row: DebtLedgerRow, event?: Event): void {
    event?.stopPropagation();
    if (!row.sales_order_id) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: row.sales_order_id },
    });
  }

  /** Tono del estado (.lp-status[data-tone]) por tipo de movimiento. */
  movementTone(type: DebtMovementType): 'good' | 'warn' | 'bad' | 'neutral' {
    switch (type) {
      case 'charge':
        return 'bad';
      case 'payment':
      case 'credit_note':
        return 'good';
      case 'charge_reversal':
      case 'payment_reversal':
      case 'credit_note_reversal':
        return 'warn';
      default:
        return 'neutral';
    }
  }

  /** Chip del cliente filtrado (se quita con la ×). */
  customerChips(): FilterChip[] {
    return this.customerId ? [{ key: 'customer', label: `Cliente: ${this.customerName || this.customerId}` }] : [];
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total() / Math.max(1, this.limit)));
  }

  /** Paginador de tarjetas (< 1280px). */
  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.page) return;
    this.onPageChange({ page });
  }

  /** Monto principal de la tarjeta de movimiento: cargo o abono. */
  ledgerAmount(row: DebtLedgerRow): string {
    if (row.charge_amount) return `+${this.formatMoney(row.charge_amount, row.currency)}`;
    if (row.payment_amount) return `−${this.formatMoney(row.payment_amount, row.currency)}`;
    return this.formatMoney(row.order_balance_after, row.currency);
  }

  ledgerMeta(row: DebtLedgerRow): string {
    const parts: string[] = [];
    if (row.folio) parts.push(row.folio);
    if (row.order_balance_after != null) parts.push(`Saldo ${this.formatMoney(row.order_balance_after, row.currency)}`);
    if (row.description) parts.push(row.description);
    return parts.join(' · ');
  }

  agingMeta(row: DebtAgingRow): string {
    const parts: string[] = [];
    const lateMxn = this.overdue(row, 'MXN');
    const lateUsd = this.overdue(row, 'USD');
    if (lateMxn > 0) parts.push(`Vencido ${this.formatMoney(lateMxn, 'MXN')}`);
    if (lateUsd > 0) parts.push(`Vencido ${this.formatMoney(lateUsd, 'USD')}`);
    parts.push(row.customer_rfc || 'Sin RFC');
    if (row.fiscal_razon_social) parts.push(row.fiscal_razon_social);
    if (row.credit_limit != null) parts.push(`Límite ${this.formatMoney(row.credit_limit)}`);
    if (row.credit_days != null) parts.push(`${row.credit_days} días`);
    return parts.join(' · ');
  }

  formatMoney(value: number | null | undefined, currency: DebtCurrency | string = 'MXN'): string {
    if (value == null) return '—';
    const code = currency === 'USD' ? 'USD' : 'MXN';
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: code,
    }).format(value);
  }

  orderCountLabel(count: number): string {
    return count === 1 ? '1 orden' : `${count} órdenes`;
  }

  overdue(row: DebtAgingRow | DebtAgingTotals, currency: DebtCurrency): number {
    if (currency === 'USD') {
      return row.usd_d1_30 + row.usd_d31_60 + row.usd_d61_90 + row.usd_d91_plus;
    }
    return row.d1_30 + row.d31_60 + row.d61_90 + row.d91_plus;
  }

  agingTitle(row: DebtAgingRow | DebtAgingTotals, currency: DebtCurrency): string {
    const buckets: Array<[string, number]> =
      currency === 'USD'
        ? [
            ['Por vencer', row.usd_current],
            ['1–30', row.usd_d1_30],
            ['31–60', row.usd_d31_60],
            ['61–90', row.usd_d61_90],
            ['+90', row.usd_d91_plus],
          ]
        : [
            ['Por vencer', row.current],
            ['1–30', row.d1_30],
            ['31–60', row.d31_60],
            ['61–90', row.d61_90],
            ['+90', row.d91_plus],
          ];
    const parts = buckets
      .filter(([, amount]) => amount > 0)
      .map(([label, amount]) => `${label} ${this.formatMoney(amount, currency)}`);
    return parts.join(' · ') || 'Sin saldo';
  }

  showCustomerBalance(row: DebtLedgerRow, currency: DebtCurrency): boolean {
    const amount = currency === 'USD' ? row.balance_usd : row.balance_mxn;
    if (amount == null) return false;
    if (amount !== 0) return true;
    return (row.currency || 'MXN') === currency;
  }

  private currencyStat(totals: DebtAgingTotals, currency: DebtCurrency): StatStripItem {
    const usd = currency === 'USD';
    const late = this.overdue(totals, currency);
    const orders = this.orderCountLabel(usd ? totals.usd_order_count : totals.mxn_order_count);
    return {
      key: currency,
      label: usd ? 'Dólares' : 'Pesos',
      amount: this.formatMoney(usd ? totals.usd_total : totals.total, currency),
      meta: late > 0 ? `${orders} · vencido ${this.formatMoney(late, currency)}` : orders,
      hint: this.agingTitle(totals, currency),
      clickable: false,
    };
  }

  formatDay(value: string | null, dateOnly = false): string {
    if (!value) return '—';
    if (dateOnly || isCalendarDay(value)) return formatCalendarDay(value);
    return mexicoParts(value)?.day ?? '—';
  }

  formatTime(value: string | null): string {
    if (!value || isCalendarDay(value)) return '';
    return mexicoParts(value)?.time ?? '';
  }

  loadReport(): void {
    this.rememberView();
    if (this.rangeIncomplete || this.fiscalRequired) {
      this.aging.set([]);
      this.agingTotals.set(null);
      this.ledger.set([]);
      this.periodLabel.set('');
      this.total.set(0);
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.debtFlowService.getReport(this.currentQuery()).subscribe({
      next: (res) => {
        this.aging.set(res.aging ?? []);
        this.agingTotals.set(res.aging_totals ?? null);
        this.ledger.set(res.ledger ?? []);
        this.periodLabel.set(res.filters_applied?.period_label ?? '');
        this.total.set(Number(res.total ?? 0));
        this.page = Number(res.page ?? this.page);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.aging.set([]);
        this.agingTotals.set(null);
        this.ledger.set([]);
        this.total.set(0);
        this.toast.error(resolveHttpErrorMessage(err, 'No se pudo cargar el flujo de deuda'));
      },
    });
  }

  downloadExcel(): void {
    if (this.rangeIncomplete || this.fiscalRequired || this.exporting()) return;
    this.exporting.set(true);
    const query = this.currentQuery();
    delete query.page;
    delete query.limit;
    this.debtFlowService.exportExcel(query).subscribe({
      next: ({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: (err) => {
        this.exporting.set(false);
        const message = err instanceof Error ? err.message : 'No se pudo descargar el Excel';
        this.toast.error(message);
      },
    });
  }

  private resetPageAndLoad(): void {
    this.page = 1;
    this.loadReport();
  }

  private readViewFromUrl(): void {
    const params = this.route.snapshot.queryParamMap;
    const view = debtViewFromQuery(params.get('dview'));
    if (view) this.view = view;
    const period = debtPeriodFromQuery(params.get('dperiod'));
    if (period) this.datePreset = period;
    this.customDateFrom = params.get('dfrom') ?? '';
    this.customDateTo = params.get('dto') ?? '';
    this.search = params.get('dq') ?? '';
    const customerId = Number(params.get('dcust'));
    if (Number.isInteger(customerId) && customerId > 0) {
      this.customerId = customerId;
      this.customerName = params.get('dname') ?? '';
    }
    this.page = pageFromQuery(params.get('dpage'));
  }

  private rememberView(): void {
    void replaceQuery(this.router, this.route, {
      dq: this.search.trim() || null,
      dview: this.view === 'aging' ? null : this.view,
      dperiod: this.datePreset === 'month' ? null : this.datePreset,
      dfrom: this.datePreset === 'range' ? this.customDateFrom || null : null,
      dto: this.datePreset === 'range' ? this.customDateTo || null : null,
      dcust: this.customerId,
      dname: this.customerId ? this.customerName || null : null,
      dpage: this.page > 1 ? this.page : null,
    });
  }

  private applyLocationFromQuery(): void {
    const list = this.locations();
    const fiscalFromUrl = this.route.snapshot.queryParamMap.get('fiscal_configuration_id')?.trim() || '';
    if (fiscalFromUrl && list.some((fiscal) => fiscal.id === fiscalFromUrl)) {
      this.fiscalConfigurationId = fiscalFromUrl;
      return;
    }
    if (!this.fiscalConfigurationId && list.length > 0) {
      this.fiscalConfigurationId = list[0].id;
    }
  }

  private persistDebtFilters(): void {
    const fiscal = this.fiscalConfigurationId.trim();
    const currentFiscal = this.route.snapshot.queryParamMap.get('fiscal_configuration_id') ?? '';
    if (currentFiscal === fiscal) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { fiscal_configuration_id: fiscal || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private currentQuery(): DebtFlowQueryParams {
    const query: DebtFlowQueryParams = {
      fiscal_configuration_id: this.fiscalConfigurationId,
      view: this.view,
      period: this.datePreset,
      page: this.page,
      limit: this.limit,
    };
    if (this.customerId) query.customer_id = this.customerId;
    if (this.search.trim()) query.search = this.search.trim();
    if (this.datePreset === 'range') {
      query.date_from = this.customDateFrom;
      query.date_to = this.customDateTo;
    }
    return query;
  }
}
