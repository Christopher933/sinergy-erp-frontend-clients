import { Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, SimpleChanges, TemplateRef, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { debounceTime, distinctUntilChanged, Subject, takeUntil } from 'rxjs';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IColumn, IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { ToastService } from '../../../../core/services/toast.service';
import { formatUnitCurrency } from '../../../../core/utils/unit-money.util';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { QuotationDetailDialogComponent } from '../../../quotations/components/quotation-detail-dialog/quotation-detail-dialog.component';
import { AccountingPeriod, AverageCostReportRow, AverageCostReportSummary } from '../../models/accounting.model';
import { AccountingService } from '../../services/accounting.service';
import { sharedBranchIdFromParams } from '../../utils/branch-query.util';
import { pageFromQuery, replaceQuery } from '../../utils/accounting-view-query.util';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-average-cost-report-tab',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatatableWrapperComponent, StatStripComponent],
  templateUrl: './average-cost-report-tab.component.html',
  styleUrl: './average-cost-report-tab.component.scss',
})
export class AverageCostReportTabComponent implements OnChanges, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<unknown>;

  @Input() billingBranchId = '';
  @Input() period: AccountingPeriod = 'month';
  @Input() dateFrom = '';
  @Input() dateTo = '';
  @Input() reloadToken = 0;

  /** Búsqueda de cliente, folio, tipo o estatus. */
  searchControl = new FormControl('', { nonNullable: true });
  private destroy$ = new Subject<void>();
  summary = signal<AverageCostReportSummary | null>(null);
  exporting = signal(false);
  /** Ayuda del reporte (ícono i). */
  infoOpen = signal(false);
  branchMissing = signal(false);
  private requestId = 0;
  private viewReady = false;
  private readonly restoredPage: number;

  tableConfig = signal<IDatatableConfig>({
    rows: [] as AverageCostReportRow[],
    columns: this.columns(),
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: {
      title: 'Sin ventas en este periodo',
      subtitle: 'No hay recibos, facturas ni notas para la sucursal y las fechas elegidas',
    },
    columnMode: 'standard',
    reorderable: false,
  });

  /** Tira de stats compacta con los totales que ya manda el API. */
  readonly summaryStats = computed<StatStripItem[]>(() => {
    const summary = this.summary();
    if (!summary) return [];
    const tone = this.marginTone(summary.margin_percent);
    return [
      { key: 'documents', label: 'Documentos', count: summary.document_count, clickable: false },
      {
        key: 'sale',
        label: 'Total venta',
        amount: this.formatMoney(summary.sale_total),
        meta: `Impuesto ${this.formatMoney(summary.tax)}`,
        hint: `Importe ${this.formatMoney(summary.amount)} · Descuento ${this.formatMoney(summary.discount)} · Impuesto ${this.formatMoney(summary.tax)}`,
        clickable: false,
      },
      { key: 'cost', label: 'Total costo', amount: this.formatMoney(summary.cost_total), clickable: false },
      {
        key: 'profit',
        label: 'Utilidad',
        amount: this.formatMoney(summary.profit),
        meta: `${this.formatPercent(summary.margin_percent)} margen`,
        tone: summary.profit < 0 || tone === 'bad' ? 'late' : tone === 'good' ? 'good' : 'default',
        clickable: false,
      },
    ];
  });

  /** Páginas para el paginador de tarjetas (< 1280px). */
  readonly totalPages = computed(() => {
    const cfg = this.tableConfig();
    return Math.max(1, Math.ceil((cfg.totalResults ?? 0) / Math.max(1, cfg.limit ?? 20)));
  });

  constructor(
    private accountingService: AccountingService,
    private dialog: MatDialog,
    private toast: ToastService,
    private elementRef: ElementRef<HTMLElement>,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    const params = this.route.snapshot.queryParamMap;
    this.searchControl.setValue(params.get('vq') ?? '', { emitEvent: false });
    this.restoredPage = pageFromQuery(params.get('vpage'));
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.loadPage(1));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const inputs = ['billingBranchId', 'period', 'dateFrom', 'dateTo'] as const;
    const inputChanged = inputs.some((key) => !!changes[key]);
    if (!changes['reloadToken'] && !inputChanged) return;
    const onlyReload = !!changes['reloadToken'] && !inputs.some((key) => changes[key] && !changes[key].firstChange);
    const page = !this.viewReady ? this.restoredPage : onlyReload ? (this.tableConfig().page ?? 1) : 1;
    this.viewReady = true;
    this.loadPage(page);
  }

  toggleInfo(event: MouseEvent): void {
    event.stopPropagation();
    this.infoOpen.update((open) => !open);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (target && this.elementRef.nativeElement.querySelector('.avg-info')?.contains(target)) return;
    this.infoOpen.set(false);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  readonly documentTypes = [
    { code: 1, label: 'Recibo' },
    { code: 2, label: 'Dev. efectivo' },
    { code: 3, label: 'Cancelación de recibo' },
    { code: 5, label: 'Recibo a crédito' },
    { code: 6, label: 'Factura' },
    { code: 7, label: 'Nota de crédito' },
    { code: 8, label: 'Cancelación de factura' },
    { code: 9, label: 'Cancelación de nota' },
    { code: 18, label: 'Apartado' },
    { code: 19, label: 'Abono o anticipo' },
  ];

  readonly documentStatuses = [
    { code: 1, label: 'Contado' },
    { code: 2, label: 'Crédito' },
    { code: 3, label: 'Cancelado' },
    { code: 4, label: 'Pagado' },
    { code: 5, label: 'Devolución' },
  ];

  formatMoney(value: number | null | undefined, currency = 'MXN'): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return formatUnitCurrency(value, currency === 'USD' ? 'USD' : 'MXN');
  }

  formatRate(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value) || value <= 0) return '';
    return value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  formatPercent(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return `${value.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }

  marginTone(value: number | null | undefined): 'good' | 'mid' | 'bad' | 'empty' {
    if (value == null || !Number.isFinite(value)) return 'empty';
    if (value < 0) return 'bad';
    if (value < 20) return 'mid';
    return 'good';
  }

  /** Día de calendario con el formato de la app: "Aug 3 26" ('MMM d yy'). */
  formatDay(value?: string | null): string {
    const iso = (value || '').slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    const month = match ? SHORT_MONTHS[Number(match[2]) - 1] : undefined;
    return match && month ? `${month} ${Number(match[3])} ${match[1].slice(-2)}` : '—';
  }

  /** Meta gris de la tarjeta: tipo · estatus · fecha. */
  cardMeta(row: AverageCostReportRow): string {
    return [row.type_label, row.status_label, this.formatDay(row.date)].filter(Boolean).join(' · ');
  }

  goToPage(page: number): void {
    const cfg = this.tableConfig();
    if (page < 1 || page > this.totalPages() || page === cfg.page) return;
    this.onPageChange({ page, limit: cfg.limit ?? 20 });
  }

  periodCaption(): string {
    const summary = this.summary();
    const from = summary?.date_from;
    const to = summary?.date_to;
    if (!from || !to) return '';
    const branch = summary?.branch_label?.trim();
    const dates = from === to ? this.formatDay(from) : `${this.formatDay(from)} – ${this.formatDay(to)}`;
    return branch ? `${branch} · ${dates}` : dates;
  }

  onPageChange(event: IPaginationEvent): void {
    if (event.limit && event.limit !== this.tableConfig().limit) {
      this.tableConfig.update((cfg) => ({ ...cfg, limit: event.limit }));
    }
    this.loadPage(event.page);
  }

  openDocument(row: AverageCostReportRow): void {
    if (row.quotation_id) {
      this.dialog.open(QuotationDetailDialogComponent, {
        ...ORDER_DETAIL_DIALOG_OPTIONS,
        data: { quotationId: row.quotation_id },
      });
      return;
    }
    if (!row.sales_order_id) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: row.sales_order_id },
    });
  }

  downloadExcel(): void {
    if (this.exporting() || !this.canQuery()) return;

    this.exporting.set(true);
    this.accountingService.exportAverageCostReportExcel(this.periodQuery(), this.searchControl.value).subscribe({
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
    if (!this.branchForQuery()) {
      this.branchMissing.set(true);
      this.summary.set(null);
      this.tableConfig.update((cfg) => ({ ...cfg, rows: [], totalResults: 0, loading: false, page: 1 }));
      return;
    }
    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) {
      return;
    }

    void replaceQuery(this.router, this.route, {
      vq: this.searchControl.value.trim() || null,
      vpage: page > 1 ? page : null,
    });
    this.branchMissing.set(false);
    const limit = this.tableConfig().limit;
    const requestId = ++this.requestId;
    this.tableConfig.update((cfg) => ({ ...cfg, loading: true, page }));

    this.accountingService
      .getAverageCostReport(this.periodQuery(), this.searchControl.value, page, limit)
      .subscribe({
        next: (res) => {
          if (requestId !== this.requestId) return;
          this.summary.set(res.summary ?? null);
          this.tableConfig.update((cfg) => ({
            ...cfg,
            rows: res.data,
            page: res.page,
            limit: res.limit || limit,
            totalResults: res.total,
            loading: false,
          }));
        },
        error: () => {
          if (requestId !== this.requestId) return;
          this.summary.set(null);
          this.tableConfig.update((cfg) => ({
            ...cfg,
            rows: [],
            totalResults: 0,
            loading: false,
          }));
          this.toast.error('No se pudo cargar el reporte de ventas a costo promedio');
        },
      });
  }

  private canQuery(): boolean {
    if (!this.branchForQuery()) return false;
    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) return false;
    return true;
  }

  /** La sucursal del combo. Si aún no llegó, la de la URL compartida. */
  private branchForQuery(): string {
    const fromInput = this.billingBranchId.trim();
    if (fromInput) return fromInput;
    return sharedBranchIdFromParams(this.route.snapshot.queryParamMap);
  }

  private periodQuery() {
    return {
      period: this.period,
      billing_branch_id: this.branchForQuery(),
      date_from: this.dateFrom || undefined,
      date_to: this.dateTo || undefined,
    };
  }

  private columns(): IColumn[] {
    return [
      // Documento y fecha en una celda; tipo y estatus en otra (antes 12 columnas).
      { name: 'Documento', prop: 'document', sortable: false, canAutoResize: false, width: 112 },
      { name: 'Cliente', prop: 'customer_name', sortable: false, canAutoResize: true, width: 180 },
      { name: 'Tipo', prop: 'type_code', sortable: false, canAutoResize: false, width: 150 },
      { name: 'Moneda', prop: 'source_currency', sortable: false, canAutoResize: false, width: 84 },
      { name: 'Importe', prop: 'amount', sortable: false, canAutoResize: false, width: 96 },
      { name: 'Descto', prop: 'discount', sortable: false, canAutoResize: false, width: 82 },
      { name: 'Impuesto', prop: 'tax', sortable: false, canAutoResize: false, width: 88 },
      { name: 'Total venta', prop: 'sale_total', sortable: false, canAutoResize: false, width: 100 },
      { name: 'Total costo', prop: 'cost_total', sortable: false, canAutoResize: false, width: 100 },
      { name: 'Margen', prop: 'margin_amount', sortable: false, canAutoResize: false, width: 96 },
    ];
  }
}
