import { Component, Input, OnChanges, OnInit, SimpleChanges, TemplateRef, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Banknote, CircleDollarSign, Users, Wallet } from 'lucide-angular';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { ListStatCard, ListStatStripComponent } from '../../../../core/components/list-stat-strip/list-stat-strip.component';
import { IColumn, IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { ToastService } from '../../../../core/services/toast.service';
import { formatUnitCurrency } from '../../../../core/utils/unit-money.util';
import { AccountingService } from '../../services/accounting.service';
import { AccountsReceivableListSummary, AccountsReceivableRow, PayableCurrencyView } from '../../models/accounting.model';
import { ReceivableDetailDialogComponent } from '../receivable-detail-dialog/receivable-detail-dialog.component';
import { currencyViewFromQuery, pageFromQuery, replaceQuery } from '../../utils/accounting-view-query.util';

@Component({
  selector: 'app-accounts-receivable-tab',
  standalone: true,
  imports: [CommonModule, DatatableWrapperComponent, ListStatStripComponent],
  templateUrl: './accounts-receivable-tab.component.html',
  styleUrl: './accounts-receivable-tab.component.scss',
})
export class AccountsReceivableTabComponent implements OnInit, OnChanges {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<unknown>;

  @Input() fiscalConfigurationId?: string;
  @Input() search = '';
  @Input() reloadToken = 0;

  readonly views: { id: PayableCurrencyView; label: string }[] = [
    { id: 'all', label: 'Ambos' },
    { id: 'mxn', label: 'Pesos' },
    { id: 'usd', label: 'Dólares' },
  ];

  summary = signal<AccountsReceivableListSummary | null>(null);
  currencyView = signal<PayableCurrencyView>('all');
  exporting = signal(false);

  tableConfig = signal<IDatatableConfig>({
    rows: [] as AccountsReceivableRow[],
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
    this.currencyView.set(currencyViewFromQuery(params.get('rcur')));
    this.restoredPage = pageFromQuery(params.get('rpage'));
    if (this.currencyView() !== 'all') {
      this.tableConfig.update((cfg) => ({
        ...cfg,
        columns: this.columnsFor(this.currencyView()),
        emptyState: this.emptyStateFor(this.currencyView()),
      }));
    }
  }

  ngOnInit(): void {
    this.loadPage(this.restoredPage);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const fiscalChanged =
      !!changes['fiscalConfigurationId'] && !changes['fiscalConfigurationId'].firstChange;
    const searchChanged = !!changes['search'] && !changes['search'].firstChange;
    if (fiscalChanged || searchChanged) {
      this.loadPage(1);
      return;
    }
    if (changes['reloadToken'] && !changes['reloadToken'].firstChange) {
      this.loadPage(this.tableConfig().page ?? 1);
    }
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

  statCards(): ListStatCard[] {
    const summary = this.summary();
    if (!summary) return [];
    const totalOrders = this.totalOrderCount();
    const share = (count: number) => (totalOrders > 0 ? Math.min(100, Math.round((count / totalOrders) * 100)) : 0);
    const cards: ListStatCard[] = [
      {
        key: 'accounts',
        label: 'Cuentas con saldo',
        hint: 'Razones sociales con órdenes pendientes.',
        tone: 'slate',
        icon: Users,
        value: Number(summary.total_accounts ?? 0),
        share: 100,
        footer: 'Con saldo',
        footerKind: 'quiet',
      },
    ];
    if (this.showsMxn()) {
      const count = Number(summary.total_pending_orders_mxn ?? 0);
      cards.push({
        key: 'mxn',
        label: 'Por cobrar en pesos',
        hint: 'Órdenes pendientes en pesos.',
        tone: 'indigo',
        icon: CircleDollarSign,
        value: count,
        displayValue: this.formatMoney(summary.total_amount_pending_mxn, 'MXN'),
        share: share(count),
        footer: `${count} OV`,
        footerKind: 'pill',
      });
    }
    if (this.showsUsd()) {
      const count = Number(summary.total_pending_orders_usd ?? 0);
      cards.push({
        key: 'usd',
        label: 'Por cobrar en dólares',
        hint: 'Órdenes pendientes en dólares.',
        tone: 'emerald',
        icon: Banknote,
        value: count,
        displayValue: this.formatMoney(summary.total_amount_pending_usd, 'USD'),
        share: share(count),
        footer: `${count} OV`,
        footerKind: 'pill',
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
      footer: `${totalOrders} OV`,
      footerLines: [`${totalOrders} OV`, this.exchangeRateCaption()],
      footerKind: 'pill',
    });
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

  totalMoney(row: AccountsReceivableRow): string {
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

  showsMxn(): boolean {
    return this.currencyView() !== 'usd';
  }

  showsUsd(): boolean {
    return this.currencyView() !== 'mxn';
  }

  onPageChange(event: IPaginationEvent): void {
    this.loadPage(event.page);
  }

  openReceivableDetail(row: AccountsReceivableRow): void {
    if (!row?.razon_social) return;
    this.dialog.open(ReceivableDetailDialogComponent, {
      width: '1040px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'acc-modal-panel',
      data: {
        razonSocial: row.razon_social,
        fiscalRfc: row.fiscal_rfc,
        fiscalConfigurationId: this.fiscalConfigurationId,
      },
    });
  }

  downloadExcel(): void {
    if (this.exporting()) return;

    this.exporting.set(true);
    this.accountingService
      .exportAccountsReceivableExcel(this.fiscalConfigurationId, this.search, this.currencyView())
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
    this.remember(page);
    const currency = this.currencyView();
    this.tableConfig.update((cfg) => ({ ...cfg, loading: true, page }));

    this.accountingService
      .getAccountsReceivable(this.fiscalConfigurationId, this.search, page, this.tableConfig().limit, currency)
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

  private remember(page: number): void {
    void replaceQuery(this.router, this.route, {
      rq: this.search.trim() || null,
      rcur: this.currencyView() === 'all' ? null : this.currencyView(),
      rpage: page > 1 ? page : null,
    });
  }

  private columnsFor(view: PayableCurrencyView): IColumn[] {
    const account: IColumn = { name: 'Razón social', prop: 'razon_social', sortable: false, canAutoResize: false, width: 220 };
    const mxn: IColumn = { name: 'Por cobrar en pesos', prop: 'amount_pending_mxn', sortable: false, canAutoResize: false, width: 200 };
    const usd: IColumn = { name: 'Por cobrar en dólares', prop: 'amount_pending_usd', sortable: false, canAutoResize: false, width: 210 };
    const rate: IColumn = { name: 'Tipo de cambio', prop: 'exchange_rate', sortable: false, canAutoResize: false, width: 140 };
    const total: IColumn = { name: 'Total en pesos', prop: 'amount_pending_total_mxn', sortable: false, canAutoResize: false, width: 170 };

    if (view === 'mxn') return [account, mxn, rate, total];
    if (view === 'usd') return [account, usd, rate, total];
    return [account, mxn, usd, rate, total];
  }

  private emptyStateFor(view: PayableCurrencyView): { title: string; subtitle: string } {
    if (view === 'mxn') {
      return { title: 'Sin adeudos en pesos', subtitle: 'No hay órdenes pendientes en MXN' };
    }
    if (view === 'usd') {
      return { title: 'Sin adeudos en dólares', subtitle: 'No hay órdenes pendientes en USD' };
    }
    return { title: 'Sin adeudos', subtitle: 'No hay cuentas por cobrar pendientes' };
  }

  private formatRate(rate: number): string {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(rate);
  }

  private formatRateDate(value: string | null | undefined): string | null {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return value;
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
}
