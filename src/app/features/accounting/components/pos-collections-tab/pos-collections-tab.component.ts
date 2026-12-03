import { Component, Input, OnChanges, SimpleChanges, TemplateRef, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import {
  IDatatableConfig,
  IPaginationEvent,
} from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import {
  FilterChip,
  FilterChipsComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { ToastService } from '../../../../core/services/toast.service';
import { BUSINESS_TIME_ZONE, formatCompactBusinessDate, parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { AccountingService } from '../../services/accounting.service';
import {
  AccountingPeriod,
  CollectionCustomerType,
  PosCollectionPaymentMethodKey,
  PosCollectionRow,
  PosCollectionsSummary,
} from '../../models/accounting.model';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { PosReceiptPreviewDialogComponent } from '../../../pos/components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';
import { SalesOrderInvoiceService } from '../../../sales-orders/services/sales-order-invoice.service';
import { openStampedInvoicePdf } from '../../utils/open-stamped-invoice-pdf';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { paymentMethodLabel } from '../../../pos/models/pos-collected-sales.model';
import { PosUserSummary, isForShippingFlag } from '../../../sales-orders/models/sales-order.model';
import { TaxCalculatorService } from '../../../purchase-orders/services/tax-calculator.service';
import {
  customerTypeFromQuery,
  pageFromQuery,
  paymentMethodFromQuery,
  replaceQuery,
} from '../../utils/accounting-view-query.util';

interface CollectionFilterChip {
  type: CollectionCustomerType;
  label: string;
  count: number;
}

/** Meses cortos para fechas `Ago 3 26` (mismo formato que el resto de la app). */
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'] as const;

/** Formas de pago en el orden de la tira de stats. */
const PAYMENT_METHODS: { key: PosCollectionPaymentMethodKey; label: string }[] = [
  { key: 'cash', label: 'Efectivo' },
  { key: 'card', label: 'Tarjeta' },
  { key: 'transfer', label: 'Transferencia' },
  { key: 'check', label: 'Cheque' },
  { key: 'credit', label: 'Crédito' },
];

const CUSTOMER_TYPE_LABELS: Record<CollectionCustomerType, string> = {
  all: 'Todas',
  walk_in: 'Público en general',
  invoiced: 'Facturadas',
};

@Component({
  selector: 'app-pos-collections-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, MatTooltipModule, DatatableWrapperComponent, StatStripComponent, FilterChipsComponent],
  templateUrl: './pos-collections-tab.component.html',
  styleUrl: './pos-collections-tab.component.scss',
})
export class PosCollectionsTabComponent implements OnChanges {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<unknown>;

  @Input() billingBranchId = '';
  @Input() period: AccountingPeriod = 'month';
  @Input() dateFrom = '';
  @Input() dateTo = '';
  @Input() reloadToken = 0;

  branchMissing = signal(false);
  customerType = signal<CollectionCustomerType>('all');
  paymentMethod = signal<PosCollectionPaymentMethodKey | null>(null);
  forShipping = signal(false);
  search = signal('');
  listTotal = signal(0);
  filteredAmount = signal(0);
  appliedFrom = signal('');
  appliedTo = signal('');
  exporting = signal(false);
  openingPdfId = signal<string | null>(null);
  summary = signal<PosCollectionsSummary>(this.emptySummary());
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private fetchedOnce = false;
  private readonly restoredPage: number;

  tableConfig = signal<IDatatableConfig>({
    rows: [] as PosCollectionRow[],
    columns: [
      { name: 'Folio', prop: 'folio', sortable: false, canAutoResize: false, width: 150 },
      { name: 'Cobro', prop: 'collected_at', sortable: false, canAutoResize: false, width: 128, headerTitle: 'Fecha de cobro; abajo, venta y pago' },
      { name: 'Cliente', prop: 'customer', sortable: false, canAutoResize: true, width: 200 },
      { name: 'Sucursal', prop: 'billing_branch', sortable: false, canAutoResize: false, width: 110 },
      { name: 'Vendedor / cajero', prop: 'seller', sortable: false, canAutoResize: false, width: 170 },
      { name: 'Pago', prop: 'payment_method', sortable: false, canAutoResize: false, width: 136 },
      { name: 'Cobrado', prop: 'total', sortable: false, canAutoResize: false, width: 108 },
      { name: 'Anticipo', prop: 'advance_given', sortable: false, canAutoResize: false, width: 100 },
      { name: 'Estatus', prop: 'payment_status', sortable: false, canAutoResize: false, width: 96 },
    ],
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin ventas en estas fechas', subtitle: 'No hay cobros ni abonos de crédito en el periodo' },
    columnMode: 'force',
    reorderable: false,
  });

  constructor(
    private accountingService: AccountingService,
    private dialog: MatDialog,
    private taxCalculator: TaxCalculatorService,
    private toast: ToastService,
    private invoices: SalesOrderInvoiceService,
    private route: ActivatedRoute,
    private router: Router,
  ) {
    const params = this.route.snapshot.queryParamMap;
    this.customerType.set(customerTypeFromQuery(params.get('ctype')));
    this.paymentMethod.set(paymentMethodFromQuery(params.get('pay')));
    this.forShipping.set(params.get('ship') === '1');
    this.search.set(params.get('pq') ?? '');
    this.restoredPage = pageFromQuery(params.get('ppage'));
  }

  ngOnChanges(changes: SimpleChanges): void {
    const inputs = ['billingBranchId', 'period', 'dateFrom', 'dateTo'] as const;
    const inputChanged = inputs.some((key) => !!changes[key]);
    if (!changes['reloadToken'] && !inputChanged) return;
    const onlyReload = !!changes['reloadToken'] && !inputs.some((key) => changes[key] && !changes[key].firstChange);
    const page = !this.fetchedOnce ? this.restoredPage : onlyReload ? (this.tableConfig().page ?? 1) : 1;
    if (this.billingBranchId) this.fetchedOnce = true;
    this.reload(page);
  }

  /**
   * Tira compacta: total cobrado + una celda por forma de pago. La celda filtra la
   * tabla (misma acción que las tarjetas grandes de antes); "Total" quita el filtro.
   */
  stats = computed<StatStripItem[]>(() => {
    const summary = this.summary();
    const methods = summary.by_payment_method;
    const caption = this.periodCaption();
    return [
      {
        key: null,
        label: 'Total cobrado',
        count: summary.orders_collected,
        amount: this.formatCurrency(summary.amount_collected),
        meta: caption || 'Crédito: solo abonos',
        hint: 'Crédito: solo abonos cobrados',
      },
      ...PAYMENT_METHODS.map(({ key, label }) => ({
        key,
        label,
        count: methods?.[key]?.orders ?? 0,
        amount: this.formatCurrency(methods?.[key]?.amount ?? 0),
      })),
    ];
  });

  /** Filtros activos como chips con ×. */
  activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const query = this.search().trim();
    if (query) chips.push({ key: 'search', label: `"${query}"` });
    if (this.customerType() !== 'all') chips.push({ key: 'ctype', label: CUSTOMER_TYPE_LABELS[this.customerType()] });
    const method = PAYMENT_METHODS.find((item) => item.key === this.paymentMethod());
    if (method) chips.push({ key: 'pay', label: method.label });
    if (this.forShipping()) chips.push({ key: 'ship', label: 'Envío' });
    return chips;
  });

  /** Páginas para el paginador de tarjetas (< 1280px). */
  pageCount = computed(() => {
    const cfg = this.tableConfig();
    return Math.max(1, Math.ceil((cfg.totalResults || 0) / (cfg.limit || 20)));
  });

  filterChips(): CollectionFilterChip[] {
    const summary = this.summary();
    return [
      { type: 'all', label: CUSTOMER_TYPE_LABELS.all, count: summary.orders_collected },
      { type: 'walk_in', label: CUSTOMER_TYPE_LABELS.walk_in, count: summary.walk_in_count },
      { type: 'invoiced', label: CUSTOMER_TYPE_LABELS.invoiced, count: summary.invoiced_count },
    ];
  }

  onStatSelect(key: string | null): void {
    if (key === null) {
      const current = this.paymentMethod();
      if (current) this.togglePaymentMethod(current);
      return;
    }
    this.togglePaymentMethod(key as PosCollectionPaymentMethodKey);
  }

  removeChip(key: string): void {
    if (key === 'search') {
      this.onSearchChange('');
    } else if (key === 'ctype') {
      this.setCustomerType('all');
    } else if (key === 'pay') {
      const current = this.paymentMethod();
      if (current) this.togglePaymentMethod(current);
    } else if (key === 'ship') {
      this.toggleShipping();
    }
  }

  /** Quita todos los filtros de la pestaña con una sola consulta. */
  clearFilters(): void {
    if (this.tableConfig().loading) {
      return;
    }
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.search.set('');
    this.customerType.set('all');
    this.paymentMethod.set(null);
    this.forShipping.set(false);
    this.remember(1);
    this.fetchPage(1);
  }

  toggleShipping(): void {
    if (this.tableConfig().loading) {
      return;
    }
    this.forShipping.set(!this.forShipping());
    this.remember(1);
    this.fetchPage(1);
  }

  togglePaymentMethod(key: PosCollectionPaymentMethodKey): void {
    if (this.tableConfig().loading) {
      return;
    }
    this.paymentMethod.set(this.paymentMethod() === key ? null : key);
    this.remember(1);
    this.fetchPage(1);
  }

  periodCaption(): string {
    const from = this.appliedFrom();
    const to = this.appliedTo();
    if (!from || !to) {
      return '';
    }
    if (from === to) {
      return this.formatIsoDay(from);
    }
    return `Del ${this.formatIsoDay(from)} al ${this.formatIsoDay(to)}`;
  }

  setCustomerType(type: CollectionCustomerType): void {
    if (this.customerType() === type || this.tableConfig().loading) {
      return;
    }
    this.customerType.set(type);
    this.remember(1);
    this.fetchPage(1);
  }

  onSearchChange(value: string): void {
    this.search.set(value);
    this.remember(1);
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => this.fetchPage(1), 300);
  }

  formatCurrency(value: number | string | undefined | null): string {
    const n = value == null ? 0 : typeof value === 'number' ? value : Number(value);
    return this.taxCalculator.formatCurrency(Number.isFinite(n) ? n : 0);
  }

  formatDate(value?: string | null): string {
    return formatCompactBusinessDate(value);
  }

  /** Fecha de pago: día de calendario, sin corrimiento de zona. */
  formatPaymentDate(value?: string | null): string {
    const day = (value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? this.formatIsoDay(day) : '—';
  }

  personName(user?: PosUserSummary | null): string {
    if (!user) {
      return '—';
    }
    return [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || '—';
  }

  isForShipping(row: PosCollectionRow): boolean {
    return isForShippingFlag(row.for_shipping);
  }

  sourceQuotationLabel(row: PosCollectionRow): string {
    const folio = row.source_quotation_folio?.trim();
    if (!folio) return '';
    if (folio.toUpperCase() === (row.folio || '').trim().toUpperCase()) return '';
    return `de ${folio}`;
  }

  saleKindLabel(row: PosCollectionRow): string {
    const kind = this.saleKind(row);
    if (kind === 'advance') return 'Anticipo';
    if (kind === 'credit') return 'Crédito';
    return 'Contado';
  }

  saleKindClass(row: PosCollectionRow): string {
    return `folio-kind folio-kind--${this.saleKind(row)}`;
  }

  private saleKind(row: PosCollectionRow): 'advance' | 'credit' | 'cash' {
    if (row.sale_kind === 'advance' || row.sale_kind === 'credit' || row.sale_kind === 'cash') {
      return row.sale_kind;
    }
    if (row.is_credit_payment) return 'credit';
    const folio = (row.folio || '').toUpperCase();
    if (folio.startsWith('COT') || row.payment_method === 'advance') return 'advance';
    return 'cash';
  }

  hasCollectedMoney(row: PosCollectionRow): boolean {
    const total = row.total == null ? 0 : typeof row.total === 'number' ? row.total : Number(row.total);
    return Number.isFinite(total) && total > 0;
  }

  branchCity(row: PosCollectionRow): string {
    return row.billing_branch?.city?.trim() || row.billing_branch?.label?.trim() || '—';
  }

  branchCode(row: PosCollectionRow): string {
    const code = row.billing_branch?.code?.trim() || '';
    const city = row.billing_branch?.city?.trim() || '';
    if (!code || code === city) {
      return '';
    }
    return code;
  }

  methodLabel(row: PosCollectionRow): string {
    return row.payment_method_label || paymentMethodLabel(row.payment_method);
  }

  /** Combinación del mixto (`Efectivo + Tarjeta`). Vacío si es un solo método. */
  methodDetail(row: PosCollectionRow): string {
    const detail = row.payment_breakdown_label?.trim() || '';
    if (!detail || detail === this.methodLabel(row)) {
      return '';
    }
    return detail;
  }

  methodClass(row: PosCollectionRow): string {
    const method = (row.payment_method || '').toLowerCase();
    if (method === 'cash' || method === 'card' || method === 'transfer' || method === 'check' || method === 'mixed' || method === 'credit') {
      return `pay-badge pay-badge--${method}`;
    }
    return 'pay-badge';
  }

  customerPrimary(row: PosCollectionRow): string {
    return (
      row.walk_in_name?.trim() ||
      row.customer_company_name ||
      row.customer_person_name ||
      row.customer_display_name ||
      'Público en General'
    );
  }

  customerSecondary(row: PosCollectionRow): string {
    if (row.walk_in_name?.trim()) {
      return row.walk_in_rfc?.trim() || row.customer_person_name || '';
    }
    if (row.customer_company_name && row.customer_person_name) {
      return row.customer_person_name;
    }
    return row.walk_in_rfc?.trim() || '';
  }

  shiftNote(row: PosCollectionRow): string {
    const shift = (row.shift_date || '').slice(0, 10);
    const collected = this.calendarDay(row.collected_at);
    if (!shift || !collected || shift === collected) {
      return '';
    }
    return `Corte ${this.formatIsoDay(shift)}`;
  }

  onPageChange(event: IPaginationEvent): void {
    this.remember(event.page);
    this.fetchPage(event.page);
  }

  orderId(row: PosCollectionRow): string {
    return row.sales_order_id || row.id;
  }

  openSalesOrder(row: PosCollectionRow): void {
    const orderId = this.orderId(row);
    if (!orderId) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId },
    });
  }

  openInvoicePdf(row: PosCollectionRow): void {
    const orderId = this.orderId(row);
    if (!orderId || this.openingPdfId()) return;
    openStampedInvoicePdf(
      this.dialog,
      this.invoices,
      this.toast,
      orderId,
      (busy) => this.openingPdfId.set(busy ? orderId : null),
      null,
      row.folio ? `Factura ${row.folio}` : 'Factura',
    );
  }

  openTicket(row: PosCollectionRow): void {
    const orderId = this.orderId(row);
    if (!orderId || !this.hasCollectedMoney(row)) {
      return;
    }
    this.dialog.open(PosReceiptPreviewDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
      data: {
        salesOrderId: orderId,
        useSalesOrderTicketApi: true,
        title: `Ticket ${row.folio || orderId}`,
      },
    });
  }

  downloadExcel(): void {
    if (!this.billingBranchId || this.exporting()) {
      return;
    }
    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) {
      this.toast.error('Indica fecha desde y hasta');
      return;
    }

    this.exporting.set(true);
    this.accountingService
      .exportPosCollectionsExcel(
        this.periodQuery(),
        this.customerType(),
        this.search(),
        this.paymentMethod(),
        false,
        'paid',
        this.forShipping()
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

  private reload(page: number): void {
    if (!this.billingBranchId) {
      this.branchMissing.set(true);
      this.summary.set(this.emptySummary());
      this.filteredAmount.set(0);
      this.appliedFrom.set('');
      this.appliedTo.set('');
      this.listTotal.set(0);
      this.tableConfig.update((cfg) => ({ ...cfg, rows: [], loading: false, totalResults: 0 }));
      return;
    }

    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) {
      return;
    }

    this.branchMissing.set(false);
    this.fetchPage(page);
  }

  private fetchPage(page: number): void {
    if (!this.billingBranchId) {
      return;
    }
    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) {
      return;
    }

    this.tableConfig.update((cfg) => ({ ...cfg, loading: true, page }));
    this.accountingService
      .getPosCollections(
        this.periodQuery(),
        this.customerType(),
        page,
        this.tableConfig().limit,
        this.search(),
        this.paymentMethod(),
        false,
        'paid',
        this.forShipping()
      )
      .subscribe({
        next: (res) => {
          this.listTotal.set(res.total);
          this.filteredAmount.set(res.filtered_amount);
          this.summary.set(res.summary);
          this.appliedFrom.set(res.filters_applied.date_from || '');
          this.appliedTo.set(res.filters_applied.date_to || '');
          this.tableConfig.update((cfg) => ({
            ...cfg,
            rows: res.data,
            page: res.page,
            totalResults: res.total,
            loading: false,
          }));
        },
        error: () => {
          this.listTotal.set(0);
          this.filteredAmount.set(0);
          this.summary.set(this.emptySummary());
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
      pq: this.search().trim() || null,
      ctype: this.customerType() === 'all' ? null : this.customerType(),
      pay: this.paymentMethod(),
      ship: this.forShipping() ? '1' : null,
      ppage: page > 1 ? page : null,
    });
  }

  private periodQuery() {
    return {
      period: this.period,
      billing_branch_id: this.billingBranchId,
      date_from: this.period === 'range' ? this.dateFrom : undefined,
      date_to: this.period === 'range' ? this.dateTo : undefined,
      date_basis: 'collected' as const,
    };
  }

  private calendarDay(value?: string | null): string {
    const instant = parseApiDateTime(value);
    if (!instant) {
      return '';
    }
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: BUSINESS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(instant);
  }

  private formatIsoDay(iso: string): string {
    const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
    if (!year || !month || !day) {
      return iso;
    }
    return `${MONTHS[month - 1]} ${day} ${String(year).slice(-2)}`;
  }

  private emptySummary(): PosCollectionsSummary {
    const empty = { orders: 0, amount: 0 };
    return {
      orders_collected: 0,
      amount_collected: 0,
      walk_in_count: 0,
      invoiced_count: 0,
      shipping_count: 0,
      shipping_amount: 0,
      by_payment_method: {
        cash: { ...empty },
        transfer: { ...empty },
        card: { ...empty },
        check: { ...empty },
        credit: { ...empty },
      },
    };
  }
}
