import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, TemplateRef, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { IDatatableConfig } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { AccountingService } from '../../services/accounting.service';
import {
  AccountingPeriod,
  CollectionCustomerType,
  CollectionTerminalSummary,
  PosCollectionRow,
  PosDaySummary,
  PosEnteredOrder,
  PosOpenDailyShiftSummary,
} from '../../models/accounting.model';
import { formatBusinessDateTime } from '../../../../core/utils/api-datetime.util';
import { dailyShiftIsOpen, formatPosShiftDate } from '../../../pos/models/pos-daily-shift.model';
import { PosCollectionsDialogComponent } from '../pos-collections-dialog/pos-collections-dialog.component';
import { PosShiftsDialogComponent, PosShiftsDialogView } from '../pos-shifts-dialog/pos-shifts-dialog.component';
import { TaxCalculatorService } from '../../../purchase-orders/services/tax-calculator.service';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { isForShippingFlag } from '../../../sales-orders/models/sales-order.model';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { PosReceiptPreviewDialogComponent } from '../../../pos/components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';
import { SalesOrderInvoiceService } from '../../../sales-orders/services/sales-order-invoice.service';
import { ToastService } from '../../../../core/services/toast.service';
import { openStampedInvoicePdf } from '../../utils/open-stamped-invoice-pdf';
import { ShiftLedgerComponent } from '../../../pos/components/shift-ledger/shift-ledger.component';
import { PosDailyShiftDetail, dailyShiftTerminalLabel } from '../../../pos/models/pos-daily-shift.model';
import { forkJoin, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

@Component({
  selector: 'app-pos-summary-tab',
  standalone: true,
  imports: [CommonModule, DatatableWrapperComponent, MatTooltipModule, StatStripComponent, ShiftLedgerComponent],
  templateUrl: './pos-summary-tab.component.html',
  styleUrl: './pos-summary-tab.component.scss',
})
export class PosSummaryTabComponent implements OnChanges {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<unknown>;

  @Input() billingBranchId = '';
  @Input() period: AccountingPeriod = 'today';
  @Input() dateFrom = '';
  @Input() dateTo = '';
  @Input() reloadToken = 0;
  @Output() summaryChange = new EventEmitter<PosDaySummary>();

  branchMissing = signal(false);
  loadError = signal(false);
  openingPdfId = signal<string | null>(null);
  consultedDay = signal('');
  /** Cortes del periodo con todos sus movimientos de caja (apertura → cierre). */
  cashShifts = signal<PosDailyShiftDetail[]>([]);
  loadingCashShifts = signal(false);
  collectionTerminal = signal<CollectionTerminalSummary>(this.emptyCollectionTerminal());

  /** Tarjetas (< 1280px): paginación local; la tabla de escritorio pinta todas las filas. */
  readonly cardPageSize = 20;
  cardPage = signal(1);

  tableConfig = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Folio', prop: 'folio', sortable: false, canAutoResize: false, width: 190 },
      { name: 'Hora cobro', prop: 'collected_at', sortable: false, canAutoResize: false, width: 96 },
      { name: 'Cliente', prop: 'customer_display_name', sortable: false, canAutoResize: true, width: 200 },
      { name: 'Origen', prop: 'channel', sortable: false, canAutoResize: false, width: 92 },
      { name: 'Terminal', prop: 'terminal_name', sortable: false, canAutoResize: false, width: 150 },
      { name: 'Total', prop: 'total', sortable: false, canAutoResize: false, width: 112 },
      { name: 'Anticipo', prop: 'advance_given', sortable: false, canAutoResize: false, width: 104 },
      { name: 'Pendiente', prop: 'amount_pending', sortable: false, canAutoResize: false, width: 104 },
      { name: 'Cobro', prop: 'payment_status', sortable: false, canAutoResize: false, width: 108 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 50,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin órdenes', subtitle: 'No entraron ventas de caja ni de sucursal en el día seleccionado' },
    columnMode: 'force',
    reorderable: false,
  });

  /** Tira compacta de la caja: cada celda abre el mismo diálogo que antes abrían las tarjetas grandes. */
  stats = computed<StatStripItem[]>(() => {
    const caja = this.collectionTerminal();
    const day = this.consultedDay();
    const open = caja.open_daily_shift;
    return [
      {
        key: 'all',
        label: 'Cobrado en caja',
        count: caja.orders_collected,
        amount: this.formatCurrency(caja.amount_collected),
        meta: caja.terminal_name || 'Sin terminal asignada',
        hint: `Total del corte ${day ? 'del ' + day : 'de este día'}. No incluye dinero de otro corte.`,
      },
      { key: 'walk_in', label: 'Público en general', count: caja.walk_in_count, meta: 'Ver detalle' },
      { key: 'invoiced', label: 'Facturadas', count: caja.invoiced_count, meta: 'Ver detalle' },
      { key: 'globals', label: 'Cortes globales', count: caja.daily_shifts_count, meta: 'Consultar' },
      { key: 'partials', label: 'Cortes parciales', count: caja.partial_shifts_count, meta: 'Consultar' },
      {
        key: 'open',
        label: 'Corte abierto',
        meta: this.openShiftLabel(open),
        hint: open ? 'Ver el corte' : 'Sin corte abierto',
        clickable: !!open,
      },
    ];
  });

  cardPageCount = computed(() =>
    Math.max(1, Math.ceil(this.tableConfig().rows.length / this.cardPageSize)),
  );

  cardRows = computed<PosEnteredOrder[]>(() => {
    const start = (this.cardPage() - 1) * this.cardPageSize;
    return (this.tableConfig().rows as PosEnteredOrder[]).slice(start, start + this.cardPageSize);
  });

  constructor(
    private accountingService: AccountingService,
    private dialog: MatDialog,
    private taxCalculator: TaxCalculatorService,
    private invoiceService: SalesOrderInvoiceService,
    private toast: ToastService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['reloadToken'] ||
      changes['billingBranchId'] ||
      changes['period'] ||
      changes['dateFrom'] ||
      changes['dateTo']
    ) {
      this.loadSummary();
    }
  }

  formatCurrency(value: number | string | null | undefined): string {
    const n = value == null ? 0 : Number(value);
    return this.taxCalculator.formatCurrency(Number.isFinite(n) ? n : 0);
  }

  hasPending(order: PosEnteredOrder): boolean {
    return Number(order.amount_pending ?? 0) > 0;
  }

  formatTime(value?: string): string {
    return formatBusinessDateTime(value)?.time ?? '—';
  }

  originLabel(order: PosEnteredOrder): string {
    return order.channel === 'branch' ? 'Sucursal' : 'Caja';
  }

  paymentLabel(order: PosEnteredOrder): string {
    if ((order.amount_collected ?? 0) > 0 || order.payment_status === 'Pagado') {
      return 'Cobrado';
    }
    return 'Por cobrar';
  }

  isCollected(order: PosEnteredOrder): boolean {
    return (order.amount_collected ?? 0) > 0 || order.payment_status === 'Pagado';
  }

  onStatSelect(key: string | null): void {
    if (key === 'all' || key === 'walk_in' || key === 'invoiced') {
      this.openCollections(key);
    } else if (key === 'globals' || key === 'partials') {
      this.openShifts(key);
    } else if (key === 'open') {
      this.openShifts('globals', this.collectionTerminal().open_daily_shift?.id);
    }
  }

  setCardPage(page: number): void {
    this.cardPage.set(Math.min(Math.max(1, page), this.cardPageCount()));
  }

  /** Meta gris de la tarjeta: cliente · origen · terminal. */
  cardMeta(order: PosEnteredOrder): string {
    return [order.customer_display_name || 'Sin cliente', this.originLabel(order), order.terminal_name]
      .filter(Boolean)
      .join(' · ');
  }

  isForShipping(order: PosEnteredOrder): boolean {
    return isForShippingFlag(order.for_shipping);
  }

  onOrderRow(event: { data?: PosEnteredOrder }): void {
    if (event?.data) {
      this.openOrder(event.data);
    }
  }

  openOrder(order: PosEnteredOrder): void {
    if (!order.id) {
      return;
    }
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: order.id },
    });
  }

  openTicket(order: PosEnteredOrder): void {
    if (!order.id) {
      return;
    }
    this.dialog.open(PosReceiptPreviewDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
      data: {
        salesOrderId: order.id,
        useSalesOrderTicketApi: true,
        title: `Ticket ${order.folio || order.id}`,
      },
    });
  }

  openInvoicePdf(order: PosEnteredOrder): void {
    if (!order.id || this.openingPdfId()) {
      return;
    }
    openStampedInvoicePdf(
      this.dialog,
      this.invoiceService,
      this.toast,
      order.id,
      (busy) => this.openingPdfId.set(busy ? order.id : null),
      order.invoice_id,
      order.folio ? `Factura ${order.folio}` : 'Factura',
    );
  }

  openShiftLabel(shift: PosOpenDailyShiftSummary | null | undefined): string {
    if (!shift) {
      return '—';
    }

    const dateLabel = this.formatShiftDate(shift.shift_date);
    const partials = shift.partial_shifts_count ?? 0;
    const statusLabel = dailyShiftIsOpen(shift) ? 'Abierto' : 'Cerrado';

    return `${statusLabel} · ${dateLabel} · ${partials} parc.`;
  }

  collectionOpenShiftLabel(): string {
    return this.openShiftLabel(this.collectionTerminal().open_daily_shift);
  }

  openShifts(view: PosShiftsDialogView, initialShiftId?: string): void {
    if (!this.billingBranchId) {
      return;
    }

    this.dialog.open(PosShiftsDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'acc-modal-panel',
      data: {
        billingBranchId: this.billingBranchId,
        period: this.period,
        dateFrom: this.dateFrom,
        dateTo: this.dateTo,
        view,
        initialShiftId,
      },
    });
  }

  openCollections(customerType: CollectionCustomerType): void {
    if (!this.billingBranchId) {
      return;
    }

    this.dialog.open(PosCollectionsDialogComponent, {
      width: '1200px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'acc-modal-panel',
      data: {
        collection: this.collectionTerminal(),
        billingBranchId: this.billingBranchId,
        period: this.period,
        dateFrom: this.dateFrom,
        dateTo: this.dateTo,
        customerType,
      },
    });
  }

  /** Movimientos de caja: detalle de cada corte del periodo (máx. 31). */
  private loadCashShifts(): void {
    this.loadingCashShifts.set(true);
    this.accountingService
      .getPosDailyShifts({
        period: this.period,
        billing_branch_id: this.billingBranchId,
        date_from: this.period === 'range' ? this.dateFrom : undefined,
        date_to: this.period === 'range' ? this.dateTo : undefined,
      })
      .pipe(
        switchMap((rows) =>
          rows.length
            ? forkJoin(
                rows.slice(0, 31).map((row) =>
                  this.accountingService.getPosDailyShift(row.id).pipe(catchError(() => of(null))),
                ),
              )
            : of([] as Array<PosDailyShiftDetail | null>),
        ),
      )
      .subscribe({
        next: (shifts) => {
          this.cashShifts.set(shifts.filter((shift): shift is PosDailyShiftDetail => !!shift));
          this.loadingCashShifts.set(false);
        },
        error: () => {
          this.cashShifts.set([]);
          this.loadingCashShifts.set(false);
        },
      });
  }

  cashShiftTitle(shift: PosDailyShiftDetail): string {
    const status = dailyShiftIsOpen(shift) ? 'Abierto' : 'Cerrado';
    return `Corte ${formatPosShiftDate(shift.shift_date, true)} · ${dailyShiftTerminalLabel(shift)} · ${status}`;
  }

  private loadSummary(): void {
    if (!this.billingBranchId) {
      this.branchMissing.set(true);
      this.loadError.set(false);
      this.consultedDay.set('');
      this.collectionTerminal.set(this.emptyCollectionTerminal());
      this.publishSummary(this.emptySummary());
      this.tableConfig.update((cfg) => ({ ...cfg, rows: [], loading: false, totalResults: 0 }));
      return;
    }

    if (this.period === 'range' && (!this.dateFrom || !this.dateTo)) {
      return;
    }

    this.branchMissing.set(false);
    this.loadError.set(false);
    this.tableConfig.update((cfg) => ({ ...cfg, loading: true }));
    this.loadCashShifts();

    this.accountingService
      .getPosSummary({
        period: this.period,
        billing_branch_id: this.billingBranchId,
        date_from: this.period === 'range' ? this.dateFrom : undefined,
        date_to: this.period === 'range' ? this.dateTo : undefined,
      })
      .subscribe({
        next: (res) => {
          const orders = res.entered_orders ?? [];
          const collected = res.collection_terminal?.orders_collected ?? 0;
          this.consultedDay.set(
            this.formatConsultedDay(res.filters_applied?.date_from, res.filters_applied?.date_to),
          );
          this.collectionTerminal.set(res.collection_terminal ?? this.emptyCollectionTerminal());
          if (!orders.length && collected > 0) {
            this.fillEnteredFromCollections(res.summary ?? this.emptySummary());
            return;
          }
          this.showEnteredOrders(orders, res.summary ?? this.emptySummary());
        },
        error: () => {
          this.loadError.set(true);
          this.consultedDay.set('');
          this.collectionTerminal.set(this.emptyCollectionTerminal());
          this.publishSummary(this.emptySummary());
          this.tableConfig.update((cfg) => ({
            ...cfg,
            rows: [],
            totalResults: 0,
            loading: false,
          }));
        },
      });
  }

  private showEnteredOrders(orders: PosEnteredOrder[], summary: PosDaySummary): void {
    this.publishSummary(summary);
    this.cardPage.set(1);
    this.tableConfig.update((cfg) => ({
      ...cfg,
      rows: orders,
      totalResults: orders.length,
      loading: false,
    }));
  }

  /** El API viejo manda el conteo de caja y no la lista. Esas órdenes cobradas sí se pintan. */
  private fillEnteredFromCollections(summary: PosDaySummary): void {
    this.accountingService
      .getPosCollections(
        {
          period: this.period,
          billing_branch_id: this.billingBranchId,
          date_from: this.period === 'range' ? this.dateFrom : undefined,
          date_to: this.period === 'range' ? this.dateTo : undefined,
        },
        'all',
        1,
        100,
      )
      .subscribe({
        next: (page) => {
          const orders = (page.data ?? []).map((row) => this.collectionAsEntered(row));
          const amount = orders.reduce((sum, order) => sum + order.total, 0);
          this.showEnteredOrders(orders, {
            ...summary,
            orders_entered: summary.orders_entered || orders.length,
            amount_entered: summary.amount_entered || Number(amount.toFixed(2)),
          });
        },
        error: () => this.showEnteredOrders([], summary),
      });
  }

  /** La venta se capturó en otro minuto que el cobro (ej. antes de abrir el corte). */
  saleTimeDiffers(item: PosEnteredOrder): boolean {
    return !!item.collected_at && this.formatTime(item.collected_at) !== this.formatTime(item.created_at);
  }

  timeTitle(item: PosEnteredOrder): string {
    const sale = `Venta capturada ${this.formatTime(item.created_at)}`;
    return item.collected_at ? `Cobrada en caja ${this.formatTime(item.collected_at)} · ${sale}` : `Sin cobro · ${sale}`;
  }

  private collectionAsEntered(row: PosCollectionRow): PosEnteredOrder {
    const total = Number(row.total ?? 0);
    return {
      id: row.id,
      folio: row.folio ?? null,
      created_at: row.created_at,
      collected_at: row.collected_at ?? null,
      total: Number.isFinite(total) ? total : 0,
      payment_status: row.payment_status ?? 'Pagado',
      channel: 'caja',
      terminal_name: null,
      customer_display_name: row.customer_display_name ?? row.customer_company_name ?? null,
      amount_collected: Number.isFinite(total) ? total : 0,
      for_shipping: row.for_shipping,
    };
  }

  private publishSummary(summary: PosDaySummary): void {
    this.summaryChange.emit(summary);
  }

  private emptySummary(): PosDaySummary {
    return {
      orders_entered: 0,
      amount_entered: 0,
      orders_collected: 0,
      amount_collected: 0,
      orders_pending: 0,
      amount_pending: 0,
      orders_for_shipping: 0,
      amount_for_shipping: 0,
      orders_for_shipping_pending: 0,
    };
  }

  private emptyCollectionTerminal(): CollectionTerminalSummary {
    return {
      terminal_user_id: null,
      terminal_name: null,
      orders_collected: 0,
      amount_collected: 0,
      walk_in_count: 0,
      invoiced_count: 0,
      credit_count: 0,
      daily_shifts_count: 0,
      partial_shifts_count: 0,
      open_daily_shift: null,
    };
  }

  private formatShiftDate(value: string): string {
    return formatPosShiftDate(value);
  }

  /** Día que resolvió el API. `YYYY-MM-DD` se pinta tal cual, sin pasarlo por UTC. */
  private formatConsultedDay(dateFrom?: string | null, dateTo?: string | null): string {
    const from = formatPosShiftDate(dateFrom, true);
    if (!dateFrom || from === '—') {
      return '';
    }
    const to = formatPosShiftDate(dateTo, true);
    if (!dateTo || dateTo.slice(0, 10) === dateFrom.slice(0, 10) || to === '—') {
      return from;
    }
    return `${from} – ${to}`;
  }
}
