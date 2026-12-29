import { Component, EventEmitter, HostListener, Input, OnChanges, OnInit, Output, SimpleChanges, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PdfOpening } from '../../../../core/utils/pdf-opening.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../../sales-orders/config/electronic-invoicing-permissions.config';
import { AccountingService } from '../../services/accounting.service';
import {
  GlobalInvoiceOrderRow,
  GlobalInvoicePage,
  GlobalInvoicePaymentLine,
} from '../../models/global-invoice.model';
import { sharedBranchIdFromParams } from '../../utils/branch-query.util';
import { monthFromQuery, replaceQuery } from '../../utils/accounting-view-query.util';
import { openInvoicePdfViewer } from '../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PosReceiptPreviewDialogComponent } from '../../../pos/components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';

@Component({
  selector: 'app-global-invoices-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, StatStripComponent, MatTooltipModule],
  templateUrl: './global-invoices-tab.component.html',
  styleUrl: './global-invoices-tab.component.scss',
})
export class GlobalInvoicesTabComponent implements OnInit, OnChanges {
  readonly opening = new PdfOpening();
  @Input() billingBranchId = '';
  @Output() billingBranchChange = new EventEmitter<string>();

  readonly month = signal(this.currentMonth());
  readonly branchId = signal('');
  readonly page = signal<GlobalInvoicePage | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly cancelling = signal(false);
  readonly confirmCancel = signal(false);
  readonly infoOpen = signal(false);
  readonly selected = signal<Set<string>>(new Set());
  private calendarAligned = false;
  /** Paginación local: la lista llega completa del API. */
  readonly pageSize = 25;
  readonly pageIndex = signal(1);
  readonly openingPdfId = signal<string | null>(null);
  readonly totalPages = computed(() => Math.max(1, Math.ceil((this.page()?.orders?.length ?? 0) / this.pageSize)));
  readonly pagedOrders = computed(() => {
    const orders = this.page()?.orders ?? [];
    const start = (Math.min(this.pageIndex(), this.totalPages()) - 1) * this.pageSize;
    return orders.slice(start, start + this.pageSize);
  });
  readonly rangeLabel = computed(() => {
    const total = this.page()?.orders?.length ?? 0;
    if (!total) return '';
    const start = (Math.min(this.pageIndex(), this.totalPages()) - 1) * this.pageSize;
    return `${start + 1}–${Math.min(start + this.pageSize, total)} de ${total}`;
  });

  readonly allSelected = computed(() => {
    const orders = this.page()?.orders ?? [];
    return orders.length > 0 && orders.every((order) => this.selected().has(order.id));
  });

  /** Tira de stats compacta: órdenes, total y estado de la factura del mes. */
  readonly stats = computed<StatStripItem[]>(() => {
    const data = this.page();
    if (!data) return [];
    const selected = this.selected().size;
    const items: StatStripItem[] = [
      {
        key: 'orders',
        label: 'Órdenes',
        count: data.orders_count,
        meta: data.period_label || null,
        clickable: false,
      },
      {
        key: 'total',
        label: 'Total',
        amount:
          data.orders_total != null && data.currency ? this.formatMoney(data.orders_total, data.currency) : '—',
        meta: this.canSelectOrders() && data.orders.length ? `${selected} de ${data.orders.length} marcadas` : null,
        clickable: false,
      },
    ];
    const invoice = data.invoice;
    if (invoice) {
      items.push({
        key: 'invoice',
        label: 'Factura',
        amount: this.invoiceFolio(),
        meta: this.stampLabel(invoice.stamp_status),
        tone: invoice.stamp_status === 'stamped' ? 'good' : invoice.stamp_status === 'cancel_error' ? 'late' : 'default',
        clickable: false,
      });
    } else {
      items.push({
        key: 'invoice',
        label: 'Factura',
        amount: data.cancelled_invoice ? 'Cancelada' : 'Sin factura',
        meta: data.cancelled_invoice ? this.cancelledFolio() || null : null,
        clickable: false,
      });
    }
    return items;
  });

  constructor(
    private accounting: AccountingService,
    private auth: AuthService,
    private toast: ToastService,
    private route: ActivatedRoute,
    private router: Router,
    private dialog: MatDialog,
    private salesOrders: SalesOrderService,
  ) {
    const month = monthFromQuery(this.route.snapshot.queryParamMap.get('month'));
    if (month) this.month.set(month);
  }

  ngOnInit(): void {
    const fromParent = this.billingBranchId || '';
    const fromUrl = sharedBranchIdFromParams(this.route.snapshot.queryParamMap);
    const branch = fromParent || fromUrl;
    this.branchId.set(branch);
    if (branch && branch !== fromParent) this.billingBranchChange.emit(branch);
    this.rememberMonth();
    this.load();
  }

  refresh(): void {
    this.load();
  }

  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['billingBranchId'];
    if (!change || change.firstChange) return;
    const next = this.billingBranchId || '';
    if (next === this.branchId()) return;
    this.branchId.set(next);
    this.confirmCancel.set(false);
    this.load();
  }

  onMonth(value: string): void {
    if (!/^\d{4}-\d{2}$/.test(value)) return;
    this.calendarAligned = true;
    this.month.set(value);
    this.confirmCancel.set(false);
    this.rememberMonth();
    this.load();
  }

  onBranch(value: string): void {
    this.branchId.set(value);
    this.confirmCancel.set(false);
    if (value !== this.billingBranchId) this.billingBranchChange.emit(value);
    this.load();
  }

  isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  checkedOf(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  cancelledFolio(): string {
    const invoice = this.page()?.cancelled_invoice;
    if (!invoice) return '';
    return [invoice.series, invoice.folio].filter(Boolean).join(' ');
  }

  toggle(id: string, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) next.add(id);
    else next.delete(id);
    this.selected.set(next);
  }

  toggleAll(checked: boolean): void {
    const orders = this.page()?.orders ?? [];
    this.selected.set(checked ? new Set(orders.map((order) => order.id)) : new Set());
  }

  canStamp(): boolean {
    return this.auth.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp);
  }

  canCancel(): boolean {
    return this.auth.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.cancel);
  }

  canReadInvoice(): boolean {
    return this.auth.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.read);
  }

  canSelectOrders(): boolean {
    const invoice = this.page()?.invoice;
    return !invoice || invoice.status === 'cancelled';
  }

  showGenerate(): boolean {
    return this.canSelectOrders() && (this.page()?.orders.length ?? 0) > 0;
  }

  generateDisabled(): boolean {
    const page = this.page();
    return (
      this.saving() ||
      this.loading() ||
      !this.canStamp() ||
      !page?.can_generate ||
      !this.allSelected()
    );
  }

  generateHint(): string {
    const page = this.page();
    if (!page || !this.showGenerate()) return '';
    if (!this.canStamp()) return 'No tienes permiso para timbrar.';
    if (page.blocked_reason) return page.blocked_reason;
    if (!this.allSelected()) return 'Selecciona todas las órdenes de esta sucursal para generar la factura.';
    return '';
  }

  generate(): void {
    const page = this.page();
    const branchId = page?.billing_branch_id;
    if (!page || !branchId || this.generateDisabled()) return;
    this.saving.set(true);
    this.accounting
      .generateGlobalInvoice({
        month: page.month,
        billing_branch_id: branchId,
        order_ids: page.orders.map((order) => order.id),
        environment: this.stampEnvironment(),
      })
      .subscribe({
        next: (next) => {
          this.saving.set(false);
          this.applyPage(next);
          this.toast.success('Factura a público en general timbrada.');
        },
        error: (error) => {
          this.saving.set(false);
          this.toast.error(resolveHttpErrorMessage(error, 'No se pudo generar la factura'));
          this.load();
        },
      });
  }

  askCancel(): void {
    this.confirmCancel.set(true);
  }

  cancel(): void {
    const invoice = this.page()?.invoice;
    if (!invoice || this.cancelling()) return;
    this.cancelling.set(true);
    this.accounting.cancelGlobalInvoice(invoice.id).subscribe({
      next: (next) => {
        this.cancelling.set(false);
        this.confirmCancel.set(false);
        this.applyPage(next);
        const pending = next.invoice?.stamp_status === 'cancel_pending';
        this.toast.success(
          pending
            ? 'La cancelación quedó en proceso en el SAT.'
            : 'Factura a público en general cancelada.',
        );
      },
      error: (error) => {
        this.cancelling.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cancelar la factura'));
      },
    });
  }

  openPdf(): void {
    const invoiceId = this.page()?.invoice?.electronic_invoice_id;
    if (!invoiceId) return;
    this.opening.run(invoiceId, this.accounting.getElectronicInvoicePdfUrl(invoiceId)).subscribe({
      next: (url) => {
        if (!url) {
          this.toast.error('No hay PDF de esta factura');
          return;
        }
        openInvoicePdfViewer(this.dialog, url, this.invoiceFolio() || 'Factura');
      },
      error: (error) => {
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir el PDF'));
      },
    });
  }

  invoiceFolio(): string {
    const invoice = this.page()?.invoice;
    if (!invoice) return '';
    return [invoice.series, invoice.folio].filter(Boolean).join(' ') || 'Factura público en general';
  }

  /** SAT · total · proceso de la factura vigente, en una línea. */
  invoiceMeta(): string {
    const invoice = this.page()?.invoice;
    if (!invoice) return '';
    const parts: string[] = [];
    if (invoice.sat_status) parts.push(`SAT ${invoice.sat_status}`);
    if (invoice.total) parts.push(this.formatMoney(invoice.total, invoice.currency));
    if (invoice.process_folio) parts.push(`Proceso ${invoice.process_folio}`);
    return parts.join(' · ');
  }

  stampLabel(status: string | null): string {
    switch (status) {
      case 'stamped':
        return 'Timbrada';
      case 'cancel_pending':
        return 'Cancelación en proceso';
      case 'cancelled':
        return 'Cancelada';
      case 'cancel_error':
        return 'No se pudo cancelar';
      default:
        return status ? 'En proceso' : 'En proceso';
    }
  }

  /** Tonos de .lp-status[data-tone] (punto + texto). */
  statusTone(status: string): 'good' | 'warn' | 'bad' | 'info' | 'neutral' {
    switch (status) {
      case 'Creada':
      case 'Lista para entrega':
      case 'En Camino':
        return 'info';
      case 'En Selección':
        return 'warn';
      case 'Surtida':
        return 'good';
      case 'Cancelada':
        return 'bad';
      default:
        return 'neutral';
    }
  }

  paymentTone(status: string): 'good' | 'warn' | 'bad' | 'neutral' {
    switch (status) {
      case 'Pagado':
        return 'good';
      case 'Parcial':
        return 'warn';
      case 'Pendiente':
        return 'bad';
      default:
        return 'neutral';
    }
  }

  stampTone(status: string | null): 'good' | 'warn' | 'bad' {
    switch (status) {
      case 'stamped':
        return 'good';
      case 'cancelled':
      case 'cancel_error':
        return 'bad';
      default:
        return 'warn';
    }
  }

  /** Desglose del total en una línea: descuento, IVA e IEPS (solo los que existen). */
  totalBreakdown(order: GlobalInvoiceOrderRow): string {
    const currency = order.currency;
    const parts: string[] = [];
    if (order.discount_total) parts.push(`Desc. ${this.formatMoney(order.discount_total, currency)}`);
    if (order.iva_total) parts.push(`IVA ${this.formatMoney(order.iva_total, currency)}`);
    if (order.ieps_total) parts.push(`IEPS ${this.formatMoney(order.ieps_total, currency)}`);
    return parts.join(' · ');
  }

  /** Forma de pago en una línea (para tarjetas y títulos). */
  paymentSummary(order: GlobalInvoiceOrderRow): string {
    if (this.showBreakdown(order)) {
      const lines = order.payment_lines.map((line) => `${line.label} ${this.lineAmount(line)}`);
      return [order.payment_breakdown_label || 'Mixto', ...lines].join(' · ');
    }
    return order.payment_method_label || '';
  }

  cardMeta(order: GlobalInvoiceOrderRow): string {
    return [order.general_status, order.company_name, this.paymentSummary(order)].filter(Boolean).join(' · ');
  }

  @HostListener('document:keydown.escape')
  closeInfo(): void {
    this.infoOpen.set(false);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.pageIndex.set(page);
  }

  /** Vista previa del ticket de la orden. */
  openTicket(order: { id: string; folio?: string | null }): void {
    this.dialog.open(PosReceiptPreviewDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
      data: { salesOrderId: order.id, useSalesOrderTicketApi: true, title: `Ticket ${order.folio || ''}`.trim() },
    });
  }

  /** PDF del ticket de la orden (80 mm). */
  openTicketPdf(order: { id: string; folio?: string | null }): void {
    if (this.openingPdfId()) return;
    this.openingPdfId.set(order.id);
    const folio = order.folio || 'ticket';
    this.salesOrders.downloadTicketPdf(order.id).subscribe({
      next: (blob) => {
        this.openingPdfId.set(null);
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), `TICKET-${folio}`, `TICKET-${folio}.pdf`, 'ticket');
      },
      error: () => {
        this.openingPdfId.set(null);
        this.toast.error('No se pudo abrir el PDF de la orden');
      },
    });
  }

  openOrder(orderId: string): void {
    if (!orderId) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId },
    });
  }

  infoLines(): string[] {
    const policy = this.page()?.policy;
    const lines = [
      'Son las órdenes de esta sucursal, del mes elegido, que el cliente todavía no facturó.',
      'La factura a público en general se emite con todas. Hay que dejarlas marcadas. Queda una vigente por sucursal.',
      'La factura queda arriba de la lista. Se puede ver el PDF, cancelarla y, cuando el SAT la cancele, generar otra.',
    ];
    if (!policy) {
      lines.push('Elige la sucursal. La hora, la zona horaria y el cierre del mes se configuran en su razón social.');
      return lines;
    }
    const hour = this.hourLabel(policy.hour);
    const zone = policy.timezone_label || 'Tijuana';
    if (policy.auto_enabled && hour) {
      lines.push(
        `Esta razón social timbra sola el último día del mes a las ${hour} (${zone}). Toma las que sigan sin factura. En la nota de cada orden queda un folio del proceso, como FAPG-20261130-01.`,
      );
    } else {
      lines.push('El timbrado automático está apagado en esta razón social. Se genera aquí, a mano.');
    }
    if (policy.block_after_month && hour) {
      lines.push(
        `A partir de las ${hour} del último día del mes (${zone}) ya no se puede facturar la orden por separado, ni desde la orden ni en el portal. Sí se puede incluir en esta factura.`,
      );
    } else if (!policy.block_after_month) {
      lines.push(
        'Si en la razón social se activa «No permitir facturar órdenes después del mes de la orden», después de esa hora la orden ya no se factura por separado.',
      );
    }
    return lines;
  }

  /** Fecha con el formato de la app: "Aug 3 26" ('MMM d yy'), en la zona de la razón social. */
  formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-US', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      timeZone: this.page()?.policy?.timezone || 'America/Tijuana',
    }).formatToParts(date);
    const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
    return `${pick('month')} ${pick('day')} ${pick('year')}`;
  }

  currencyCode(currency: string | null | undefined): string {
    const code = (currency || 'MXN').trim().toUpperCase();
    return code || 'MXN';
  }

  formatMoney(value: number, currency = 'MXN'): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: currency || 'MXN',
    }).format(Number.isFinite(value) ? value : 0);
  }

  lineAmount(line: GlobalInvoicePaymentLine): string {
    const parts: string[] = [];
    if (line.amount_mxn > 0) parts.push(this.formatMoney(line.amount_mxn, 'MXN'));
    if (line.amount_usd > 0) parts.push(this.formatMoney(line.amount_usd, 'USD'));
    return parts.join(' · ');
  }

  showBreakdown(order: GlobalInvoiceOrderRow): boolean {
    return order.payment_lines.length > 1 || order.payment_method === 'mixed';
  }

  private rememberMonth(): void {
    void replaceQuery(this.router, this.route, { month: this.month() });
  }

  private load(): void {
    this.loading.set(true);
    this.accounting.getGlobalInvoices(this.month(), this.branchId() || undefined).subscribe({
      next: (page) => {
        this.loading.set(false);
        this.applyPage(page);
      },
      error: (error) => {
        this.loading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cargar el mes'));
      },
    });
  }

  private applyPage(page: GlobalInvoicePage): void {
    const calendar = page.policy?.calendar_month;
    if (
      !this.calendarAligned &&
      calendar &&
      /^\d{4}-\d{2}$/.test(calendar) &&
      calendar !== this.month()
    ) {
      this.calendarAligned = true;
      this.month.set(calendar);
      this.load();
      return;
    }
    if (calendar) this.calendarAligned = true;
    this.page.set(page);
    this.pageIndex.set(1);
    const next = page.billing_branch_id ?? '';
    if (next !== this.branchId()) this.branchId.set(next);
    if (next && next !== this.billingBranchId) this.billingBranchChange.emit(next);
    const selectable = !page.invoice || page.invoice.status === 'cancelled';
    this.selected.set(selectable ? new Set(page.orders.map((order) => order.id)) : new Set());
  }

  private currentMonth(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Tijuana',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((part) => part.type === 'year')?.value ?? '0000';
    const month = parts.find((part) => part.type === 'month')?.value ?? '01';
    return `${year}-${month}`;
  }

  private hourLabel(hour: number | null | undefined): string {
    if (hour == null || !Number.isInteger(hour)) return '';
    return `${String(hour).padStart(2, '0')}:00`;
  }

  private stampEnvironment(): 'demo' | 'production' {
    if (typeof window === 'undefined') return 'production';
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' ? 'demo' : 'production';
  }
}
