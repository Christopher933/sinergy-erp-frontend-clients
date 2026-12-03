import { Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, TemplateRef, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { debounceTime, distinctUntilChanged, Subject, takeUntil } from 'rxjs';
import { Banknote, CircleDollarSign, Users, Wallet } from 'lucide-angular';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { ListStatCard, ListStatStripComponent } from '../../../../core/components/list-stat-strip/list-stat-strip.component';
import { IColumn, IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { ToastService } from '../../../../core/services/toast.service';
import { formatUnitCurrency } from '../../../../core/utils/unit-money.util';
import { AccountingService } from '../../services/accounting.service';
import { AccountingPeriod, AccountsPayableListSummary, AccountsPayableVendorRow, PayableCurrencyView } from '../../models/accounting.model';
import { VendorPayableDetailDialogComponent } from '../vendor-payable-detail-dialog/vendor-payable-detail-dialog.component';
import { currencyViewFromQuery, pageFromQuery, replaceQuery } from '../../utils/accounting-view-query.util';

@Component({
  selector: 'app-accounts-payable-tab',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatatableWrapperComponent, ListStatStripComponent],
  templateUrl: './accounts-payable-tab.component.html',
  styleUrl: './accounts-payable-tab.component.scss',
})
export class AccountsPayableTabComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<unknown>;

  @Input() period: AccountingPeriod = 'month';
  @Input() dateFrom = '';
  @Input() dateTo = '';
  @Input() fiscalConfigurationId = '';
  @Input() reloadToken = 0;

  readonly views: { id: PayableCurrencyView; label: string }[] = [
    { id: 'all', label: 'Ambos' },
    { id: 'mxn', label: 'Pesos' },
    { id: 'usd', label: 'Dólares' },
  ];

  searchControl = new FormControl('', { nonNullable: true });
  private destroy$ = new Subject<void>();
  summary = signal<AccountsPayableListSummary | null>(null);
  currencyView = signal<PayableCurrencyView>('all');
  exporting = signal(false);

  tableConfig = signal<IDatatableConfig>({
    rows: [] as AccountsPayableVendorRow[],
    columns: this.columnsFor('all'),
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: this.emptyStateFor('all'),
    columnMode: 'force',
    reorderable: false,
  });

  private readonly restoredPage: number;

  constructor(
    private accountingService: AccountingService,
    private dialog: MatDialog,
    private toast: ToastService,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    const params = this.route.snapshot.queryParamMap;
    this.searchControl.setValue(params.get('aq') ?? '', { emitEvent: false });
    this.currencyView.set(currencyViewFromQuery(params.get('acur')));
    this.restoredPage = pageFromQuery(params.get('apage'));
    if (this.currencyView() !== 'all') {
      this.tableConfig.update((cfg) => ({
        ...cfg,
        columns: this.columnsFor(this.currencyView()),
        emptyState: this.emptyStateFor(this.currencyView()),
      }));
    }
  }

  ngOnInit(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.loadPage(1));

    this.loadPage(this.restoredPage);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const periodChanged = !!changes['period'] && !changes['period'].firstChange;
    const fromChanged = !!changes['dateFrom'] && !changes['dateFrom'].firstChange;
    const toChanged = !!changes['dateTo'] && !changes['dateTo'].firstChange;
    const fiscalChanged =
      !!changes['fiscalConfigurationId'] && !changes['fiscalConfigurationId'].firstChange;
    if (periodChanged || fromChanged || toChanged || fiscalChanged) {
      this.loadPage(1);
      return;
    }
    if (changes['reloadToken'] && !changes['reloadToken'].firstChange) {
      this.loadPage(this.tableConfig().page ?? 1);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  setCurrencyView(view: PayableCurrencyView): void {
    if (this.currencyView() === view) return;
    this.currencyView.set(view);
    this.tableConfig.update((cfg) => ({
      ...cfg,
      columns: this.columnsFor(view),
      emptyState: this.emptyStateFor(view),
      page: 1,
      loading: true,
    }));
    this.loadPage(1);
  }

  vendorLabel(row: AccountsPayableVendorRow): string {
    return row.razon_social?.trim() || row.company_name?.trim() || row.vendor_name?.trim() || '—';
  }

  /** Nombre comercial, cuando no es la misma razón social. */
  vendorSecondary(row: AccountsPayableVendorRow): string {
    const primary = this.vendorLabel(row);
    const commercial = row.company_name?.trim() || row.vendor_name?.trim() || '';
    if (!commercial || commercial === primary) return '';
    return commercial;
  }

  periodCaption(): string {
    if (this.period === 'range' && this.dateFrom && this.dateTo) {
      return `Creadas del ${this.formatInputDate(this.dateFrom)} al ${this.formatInputDate(this.dateTo)}`;
    }
    if (this.period === 'month') return 'Creadas en el mes actual';
    return 'Saldo pendiente completo. Mes o Rango dejan solo esas fechas.';
  }

  statCards(): ListStatCard[] {
    const summary = this.summary();
    if (!summary) return [];
    const totalOrders = this.totalOrderCount();
    const share = (count: number) => (totalOrders > 0 ? Math.min(100, Math.round((count / totalOrders) * 100)) : 0);
    const cards: ListStatCard[] = [
      {
        key: 'vendors',
        label: 'Proveedores con saldo',
        hint: 'Proveedores con órdenes de compra pendientes.',
        tone: 'slate',
        icon: Users,
        value: Number(summary.total_vendors ?? 0),
        share: 100,
        footer: 'Con saldo',
        footerKind: 'quiet',
      },
    ];
    if (this.showsMxn()) {
      const count = Number(summary.total_pending_orders_mxn ?? 0);
      cards.push({
        key: 'mxn',
        label: 'Adeudado en pesos',
        hint: 'Órdenes de compra pendientes en pesos.',
        tone: 'indigo',
        icon: CircleDollarSign,
        value: count,
        displayValue: this.formatMoney(summary.total_amount_pending_mxn, 'MXN'),
        share: share(count),
        footer: `${count} OC`,
        footerKind: 'debt',
      });
    }
    if (this.showsUsd()) {
      const count = Number(summary.total_pending_orders_usd ?? 0);
      cards.push({
        key: 'usd',
        label: 'Adeudado en dólares',
        hint: 'Órdenes de compra pendientes en dólares.',
        tone: 'emerald',
        icon: Banknote,
        value: count,
        displayValue: this.formatMoney(summary.total_amount_pending_usd, 'USD'),
        share: share(count),
        footer: `${count} OC`,
        footerKind: 'debt',
      });
    }
    cards.push({
      key: 'total',
      label: 'Total en pesos',
      hint: 'Suma en pesos con el tipo de cambio del día.',
      tone: 'sky',
      icon: Wallet,
      value: totalOrders,
      displayValue: this.summaryTotalLabel(),
      share: totalOrders > 0 ? 100 : 0,
      footer: `${totalOrders} OC`,
      footerLines: [`${totalOrders} OC`, this.exchangeRateCaption()],
      footerKind: 'pill',
    });
    if (this.showsMxn()) {
      cards.push({
        key: 'credit-mxn',
        label: 'A favor en pesos',
        hint: 'Saldo a favor del proveedor en pesos.',
        tone: 'amber',
        icon: CircleDollarSign,
        value: 0,
        displayValue: this.formatMoney(summary.total_credit_balance_mxn, 'MXN'),
        share: 0,
        shareLabel: 'MXN',
        footer: 'Saldo a favor',
        footerKind: 'ok',
      });
    }
    if (this.showsUsd()) {
      cards.push({
        key: 'credit-usd',
        label: 'A favor en dólares',
        hint: 'Saldo a favor del proveedor en dólares.',
        tone: 'amber',
        icon: CircleDollarSign,
        value: 0,
        displayValue: this.formatMoney(summary.total_credit_balance_usd, 'USD'),
        share: 0,
        shareLabel: 'USD',
        footer: 'Saldo a favor',
        footerKind: 'ok',
      });
    }
    return cards;
  }

  formatMoney(value: number | null | undefined, currency: 'MXN' | 'USD'): string {
    return formatUnitCurrency(value ?? 0, currency);
  }

  summaryTotalLabel(): string {
    const total = this.summary()?.total_amount_pending_total_mxn;
    if (total == null || !Number.isFinite(total)) return '—';
    return this.formatMoney(total, 'MXN');
  }

  totalMoney(row: AccountsPayableVendorRow): string {
    const total = row.amount_pending_total_mxn;
    if (total == null || !Number.isFinite(total)) return '—';
    return this.formatMoney(total, 'MXN');
  }

  exchangeRateText(): string {
    const rate = this.summary()?.exchange_rate;
    if (rate == null || !Number.isFinite(rate) || rate <= 0) return '—';
    return this.formatRate(rate);
  }

  exchangeRateCaption(): string {
    const rate = this.summary()?.exchange_rate;
    if (rate == null || !Number.isFinite(rate) || rate <= 0) return 'Sin tipo de cambio del día';
    const date = this.formatRateDate(this.summary()?.exchange_rate_date);
    return date ? `TC del día ${this.formatRate(rate)} · ${date}` : `TC del día ${this.formatRate(rate)}`;
  }

  totalOrderCount(): number {
    const summary = this.summary();
    if (!summary) return 0;
    const mxn = this.showsMxn() ? Number(summary.total_pending_orders_mxn ?? 0) : 0;
    const usd = this.showsUsd() ? Number(summary.total_pending_orders_usd ?? 0) : 0;
    return mxn + usd;
  }

  barWidth(pct: number | null | undefined): number {
    const value = Number(pct ?? 0);
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.min(value, 100);
  }

  progressColor(pct: number): string {
    if (pct > 80) return 'danger';
    if (pct >= 50) return 'warning';
    return 'success';
  }

  showsMxn(): boolean {
    return this.currencyView() !== 'usd';
  }

  showsUsd(): boolean {
    return this.currencyView() !== 'mxn';
  }

  onPageChange(event: IPaginationEvent): void {
    this.loadPage(event.page);
  }

  /** Modal con las OC pendientes de este proveedor, sin salir de cobranza. */
  openVendorPurchaseOrders(row: AccountsPayableVendorRow): void {
    if (!row.vendor_id) {
      return;
    }

    this.dialog.open(VendorPayableDetailDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'acc-modal-panel',
      autoFocus: false,
      data: {
        vendorId: row.vendor_id,
        vendorLabel: this.vendorLabel(row),
        currency: this.currencyView(),
        period: this.periodForQuery(),
        dateFrom: this.dateFrom,
        dateTo: this.dateTo,
        fiscalConfigurationId: this.fiscalConfigurationId || undefined,
      },
    });
  }

  downloadExcel(): void {
    if (this.exporting()) return;

    this.exporting.set(true);
    this.accountingService
      .exportAccountsPayableExcel(
        this.searchControl.value,
        this.currencyView(),
        this.periodForQuery(),
        this.dateFrom,
        this.dateTo,
        this.fiscalConfigurationId || undefined,
      )
      .subscribe({
      next: ({ blob, filename }) => {
        this.exporting.set(false);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: (error) => {
        this.exporting.set(false);
        this.toast.error(error?.message || 'No se pudo descargar el Excel');
      },
    });
  }

  private loadPage(page: number): void {
    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) return;

    this.remember(page);
    const currency = this.currencyView();
    this.tableConfig.update((cfg) => ({ ...cfg, loading: true, page }));

    this.accountingService
      .getAccountsPayable(
        this.searchControl.value,
        page,
        this.tableConfig().limit,
        currency,
        this.periodForQuery(),
        this.dateFrom,
        this.dateTo,
        this.fiscalConfigurationId || undefined,
      )
      .subscribe({
        next: (res) => {
          if (this.currencyView() !== currency) return;
          this.summary.set(res.summary ?? null);
          this.tableConfig.update((cfg) => ({
            ...cfg,
            rows: res.data,
            page: res.page,
            totalResults: res.total,
            loading: false,
          }));
        },
        error: () => {
          if (this.currencyView() !== currency) return;
          this.summary.set(null);
          this.tableConfig.update((cfg) => ({
            ...cfg,
            rows: [],
            totalResults: 0,
            loading: false,
          }));
        },
      });
  }

  private columnsFor(view: PayableCurrencyView): IColumn[] {
    const vendor: IColumn = { name: 'Razón social', prop: 'vendor', sortable: false, canAutoResize: false, width: 260 };
    const progress: IColumn = {
      name: 'Progreso',
      prop: 'progress',
      sortable: false,
      canAutoResize: false,
      width: view === 'all' ? 280 : 220,
    };
    const mxn: IColumn = {
      name: 'Monto adeudado en pesos',
      prop: 'amount_pending_mxn',
      sortable: false,
      canAutoResize: false,
      width: 220,
    };
    const usd: IColumn = {
      name: 'Monto adeudado en dólares',
      prop: 'amount_pending_usd',
      sortable: false,
      canAutoResize: false,
      width: 230,
    };
    const credit: IColumn = {
      name: 'Saldo a favor',
      prop: 'credit_balance',
      sortable: false,
      canAutoResize: false,
      width: 180,
    };
    const rate: IColumn = {
      name: 'Tipo de cambio',
      prop: 'exchange_rate',
      sortable: false,
      canAutoResize: false,
      width: 140,
    };
    const total: IColumn = {
      name: 'Total en pesos',
      prop: 'amount_pending_total_mxn',
      sortable: false,
      canAutoResize: false,
      width: 180,
    };

    if (view === 'mxn') return [vendor, mxn, credit, rate, total, progress];
    if (view === 'usd') return [vendor, usd, credit, rate, total, progress];
    return [vendor, mxn, usd, credit, rate, total, progress];
  }

  private formatRate(rate: number): string {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(rate);
  }

  private remember(page: number): void {
    void replaceQuery(this.router, this.route, {
      aq: this.searchControl.value.trim() || null,
      acur: this.currencyView() === 'all' ? null : this.currencyView(),
      apage: page > 1 ? page : null,
    });
  }

  /** Hoy y semana no recortan el saldo. Mes y rango sí. */
  private periodForQuery(): AccountingPeriod | undefined {
    if (this.period === 'month' || (this.period === 'range' && this.dateFrom && this.dateTo)) {
      return this.period;
    }
    return undefined;
  }

  private formatInputDate(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return value;
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  private formatRateDate(value: string | null | undefined): string | null {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return value;
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  private emptyStateFor(view: PayableCurrencyView): { title: string; subtitle: string } {
    if (view === 'mxn') {
      return { title: 'Sin adeudos en pesos', subtitle: 'No hay órdenes de compra pendientes en MXN' };
    }
    if (view === 'usd') {
      return { title: 'Sin adeudos en dólares', subtitle: 'No hay órdenes de compra pendientes en USD' };
    }
    return { title: 'Sin proveedores', subtitle: 'No hay cuentas por pagar pendientes' };
  }
}
