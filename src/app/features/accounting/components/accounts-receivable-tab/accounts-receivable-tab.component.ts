import { Component, Input, OnChanges, OnInit, SimpleChanges, TemplateRef, ViewChild, computed, signal } from '@angular/core';
import { CommonModule, formatDate as ngFormatDate } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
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
  imports: [CommonModule, DatatableWrapperComponent, StatStripComponent],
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

  /** Filas de la página actual (tarjetas en pantallas chicas). */
  readonly rows = computed(() => (this.tableConfig().rows ?? []) as AccountsReceivableRow[]);
  readonly currentPage = computed(() => Number(this.tableConfig().page) || 1);
  readonly totalPages = computed(() => {
    const cfg = this.tableConfig();
    return Math.max(1, Math.ceil((Number(cfg.totalResults) || 0) / (Number(cfg.limit) || 20)));
  });

  /** Tira de stats compacta: conteo, montos por moneda y total en pesos con el TC como nota. */
  readonly stats = computed<StatStripItem[]>(() => {
    const summary = this.summary();
    if (!summary) return [];
    const totalOrders = this.totalOrderCount();
    const items: StatStripItem[] = [
      {
        key: 'accounts',
        label: 'Cuentas con saldo',
        count: Number(summary.total_accounts ?? 0),
        meta: 'Razones sociales con pendientes',
        hint: 'Razones sociales con órdenes pendientes.',
        clickable: false,
      },
    ];
    if (this.showsMxn()) {
      const count = Number(summary.total_pending_orders_mxn ?? 0);
      items.push({
        key: 'mxn',
        label: 'Por cobrar en pesos',
        amount: this.formatMoney(summary.total_amount_pending_mxn, 'MXN'),
        meta: `${count} OV`,
        hint: 'Órdenes pendientes en pesos.',
        clickable: false,
      });
    }
    if (this.showsUsd()) {
      const count = Number(summary.total_pending_orders_usd ?? 0);
      items.push({
        key: 'usd',
        label: 'Por cobrar en dólares',
        amount: this.formatMoney(summary.total_amount_pending_usd, 'USD'),
        meta: `${count} OV`,
        hint: 'Órdenes pendientes en dólares.',
        clickable: false,
      });
    }
    items.push({
      key: 'total',
      label: 'Total en pesos',
      amount: this.summaryTotalLabel(),
      meta: `${totalOrders} OV · ${this.exchangeRateCaption()}`,
      hint: 'Suma en pesos con el tipo de cambio del sistema.',
      clickable: false,
    });
    return items;
  });

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.onPageChange({ page, limit: this.tableConfig().limit });
  }

  /** "3 OV" con las órdenes visibles según la moneda elegida. */
  orderCountLabel(row: AccountsReceivableRow): string {
    const mxn = this.showsMxn() ? Number(row.pending_order_count_mxn ?? 0) : 0;
    const usd = this.showsUsd() ? Number(row.pending_order_count_usd ?? 0) : 0;
    return `${mxn + usd} OV`;
  }

  /** Nota gris de la tarjeta: montos por moneda. */
  cardMeta(row: AccountsReceivableRow): string {
    const parts: string[] = [];
    if (this.showsMxn()) parts.push(`${this.formatMoney(row.amount_pending_mxn, 'MXN')} MXN`);
    if (this.showsUsd()) parts.push(`${this.formatMoney(row.amount_pending_usd, 'USD')} USD`);
    return parts.join(' · ');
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
    // Sin ancho fijo en la razón social: toma el espacio libre; montos a la derecha.
    const account: IColumn = { name: 'Razón social', prop: 'razon_social', sortable: false };
    const mxn: IColumn = { name: 'Por cobrar MXN', prop: 'amount_pending_mxn', sortable: false, canAutoResize: false, width: 160, headerTitle: 'Por cobrar en pesos' };
    const usd: IColumn = { name: 'Por cobrar USD', prop: 'amount_pending_usd', sortable: false, canAutoResize: false, width: 160, headerTitle: 'Por cobrar en dólares' };
    const rate: IColumn = { name: 'TC', prop: 'exchange_rate', sortable: false, canAutoResize: false, width: 90, headerTitle: 'Tipo de cambio del sistema' };
    const total: IColumn = { name: 'Total en pesos', prop: 'amount_pending_total_mxn', sortable: false, canAutoResize: false, width: 160 };
    const go: IColumn = { name: '', prop: 'go', sortable: false, canAutoResize: false, width: 32 };

    if (view === 'mxn') return [account, mxn, rate, total, go];
    if (view === 'usd') return [account, usd, rate, total, go];
    return [account, mxn, usd, rate, total, go];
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
    // Formato de la app: 'MMM d yy' (p. ej. Aug 3 26)
    return ngFormatDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])), 'MMM d yy', 'en-US');
  }
}
