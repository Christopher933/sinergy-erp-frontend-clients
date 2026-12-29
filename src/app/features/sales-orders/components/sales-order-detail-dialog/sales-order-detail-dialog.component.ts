import { LucideAngularModule, Banknote, CreditCard, Landmark, ScrollText, Shuffle, Upload, Paperclip, Trash2, Plus, Wallet } from 'lucide-angular';
import { printTicketWithPrinterFallback } from '../../../pos/utils/ensure-ticket-printer.util';
import { Component, Inject, signal, computed, ChangeDetectorRef, DestroyRef, ElementRef, effect, inject, untracked, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { AssignClientRouteModalComponent } from '../../../customers/components/assign-client-route-modal/assign-client-route-modal.component';
import { isFiscalFlagOn } from '../../../settings/utils/fiscal-tax-flags.util';
import { PdfOpening } from '../../../../core/utils/pdf-opening.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { ApiDatePipe } from '../../../../core/pipes/api-date.pipe';
import { formatApiDate, formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { SalesOrderService } from '../../services/sales-order.service';
import { openOrderConfirmation } from '../order-confirmation-dialog/order-confirmation-dialog.component';
import { ViewColorsService } from '../../services/view-colors.service';
import { ViewColorsDialogComponent, ViewColorsDialogData } from '../view-colors-dialog/view-colors-dialog.component';
import { BackorderNoticeService } from '../../services/backorder-notice.service';
import { SalesOrderControlDeskTabComponent } from '../sales-order-control-desk-tab/sales-order-control-desk-tab.component';
import {
  SalesDocumentLanguage,
  SalesOrder,
  SalesOrderDetailPayload,
  SalesOrderDiscountSummary,
  SalesOrderDocument,
  SalesOrderInvoice,
  SalesOrderLineItem,
  SalesOrderBackorderLinks,
  SalesOrderDeliveries,
  SalesOrderShippingInfo,
  TicketReciboResponse,
  isForShippingFlag,
} from '../../models/sales-order.model';
import {
  isManualSalesOrderPayment,
  salesOrderPaymentMethodLabel,
  salesOrderPaymentSourceLabel,
  SalesOrderPayment,
  SalesOrderPaymentCurrency,
  SalesOrderPaymentDocument,
  SalesOrderPaymentDisplayLine,
} from '../../models/sales-order-payment.model';
import { formatPosUser, formatPosUserName } from '../../utils/pos-user-display.util';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { resolveSalesOrderCustomerName, resolveSalesOrderCustomerId } from '../../utils/customer-display.util';
import {
  getSalesOrderDocumentChipLabel,
  getSalesOrderDocumentKind,
  isLegacySalesOrderReciboType,
  isSalesOrderTicketDocument,
} from '../../utils/sales-order-document.util';
import {
  PosSaleCollection,
  posCollectionBreakdown as buildPosCollectionBreakdown,
  posCollectionMethodLabel,
  posCollectionUsdLabel,
} from '../../../pos/models/pos-sale-collection.model';
import { normalizePosSaleReceipt } from '../../../pos/models/pos-receipt.model';
import { PosReceiptPrintService } from '../../../pos/services/pos-receipt-print.service';
import {
  POS_PRINTER_DIALOG_CONFIG,
  PosPrinterSettingsDialogComponent,
} from '../../../pos/components/pos-printer-settings-dialog/pos-printer-settings-dialog.component';
import { PosReceiptPreviewDialogComponent } from '../../../pos/components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';
import { TaxCalculatorService } from '../../../purchase-orders/services/tax-calculator.service';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { BatchDetailDialogComponent } from '../../../inventory/components/batch-detail-dialog/batch-detail-dialog.component';
import { BATCH_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/batch-detail-dialog.config';
import { BranchModalComponent } from '../../../settings/components/branch-modal/branch-modal.component';
import { FiscalConfigurationModalComponent } from '../../../settings/components/fiscal-configuration-modal/fiscal-configuration-modal.component';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { formatTitleCase } from '../../utils/sales-order-display.util';
import { salesOrderCreditChipLabel } from '../../utils/sales-order-credit.util';
import {
  salesOrderCollectionChannel,
  salesOrderCollectionChannelLabel,
  salesOrderHeaderPaymentMethodLabel,
} from '../../utils/sales-order-collection.util';
import {
  SalesOrderNotesDialogComponent,
  SalesOrderNotesDialogResult,
} from '../sales-order-notes-dialog/sales-order-notes-dialog.component';
import {
  SalesOrderSellerDialogComponent,
  SalesOrderSellerDialogMode,
  SalesOrderSellerDialogResult,
} from '../sales-order-seller-dialog/sales-order-seller-dialog.component';
import {
  SalesOrderCancelDialogComponent,
  SalesOrderCancelDialogResult,
} from '../sales-order-cancel-dialog/sales-order-cancel-dialog.component';
import {
  SalesOrderPaymentDialogComponent,
  SalesOrderPaymentDialogResult,
} from '../sales-order-payment-dialog/sales-order-payment-dialog.component';
import { SUBMODULES } from '../../../../core/config/submodules';
import { AuthService } from '../../../../core/services/auth.service';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../config/electronic-invoicing-permissions.config';
import { SalesOrderInvoicingTabComponent } from '../sales-order-invoicing-tab/sales-order-invoicing-tab.component';
import { SalesOrderInvoiceEmailTabComponent } from '../sales-order-invoice-email-tab/sales-order-invoice-email-tab.component';
import { SalesOrderDeliveriesComponent } from '../sales-order-deliveries/sales-order-deliveries.component';
import { SalesOrderShippingTabComponent } from '../sales-order-shipping-tab/sales-order-shipping-tab.component';
import { SalesOrderCreditTabComponent } from '../sales-order-credit-tab/sales-order-credit-tab.component';
import { CreateSalesOrderModalComponent } from '../create-sales-order-modal/create-sales-order-modal.component';
import { orderCloneDialogConfig } from '../../../../core/utils/order-clone.util';
import { SALES_ORDER_PERMISSIONS } from '../../config/permissions.config';
import { SalesOrderSubscriptionLinkComponent } from '../sales-order-subscription-link/sales-order-subscription-link.component';
import { RemissionService } from '../../../accounting/services/remission.service';
import { SalesOrderInvoiceService } from '../../services/sales-order-invoice.service';
import {
  defaultStampEnvironment,
  isLocalStampHost,
  SalesOrderPaymentComplementStatus,
  SalesOrderElectronicInvoice,
} from '../../models/sales-order-electronic-invoice.model';
import type { FinkokEnvironment } from '../../models/sales-order-electronic-invoice.model';
import { AdvanceInvoiceDialogComponent } from '../advance-invoice-dialog/advance-invoice-dialog.component';
import { countVigenteInvoices } from '../../utils/cfdi-xml-builder.util';
import { SHIPPING_PERMISSIONS } from '../../../logistics/config/permissions.config';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { formatUnitAmount } from '../../../../core/utils/unit-money.util';
import { EditSalesOrderLineDialogComponent } from '../edit-sales-order-line-dialog/edit-sales-order-line-dialog.component';
import { AddSalesOrderLineDialogComponent } from '../add-sales-order-line-dialog/add-sales-order-line-dialog.component';

type InstructionFilter = 'all' | 'lots' | 'billing' | 'closings' | 'cancellations';

interface InstructionSection {
  id: Exclude<InstructionFilter, 'all'>;
  label: string;
  icon: string;
  tone: 'blue' | 'violet' | 'amber' | 'rose';
  points: string[];
}

const INSTRUCTION_SECTIONS: InstructionSection[] = [
  {
    id: 'lots',
    label: 'Lotes',
    icon: 'fi fi-rr-layers',
    tone: 'blue',
    points: [
      'Al crear una orden manual, o al convertir una cotización sin mandarla a caja, el sistema aparta lotes solo: los más antiguos primero, de todos los almacenes de la sucursal. Baja la existencia y deja la salida en el kardex. La orden queda en Creada. Este detalle, tab Lotes, muestra cuáles tomó.',
      'Si marcaste selección y armado, no aparta al crear. Mesa de Control aparta al surtir, almacén por almacén.',
      'En POS aparta al registrar la venta y la orden queda Surtida. Los servicios no usan lotes. Si no hay existencia, la orden no se guarda.',
      'Cambiar la cantidad o quitar una línea suelta esos lotes y, si la orden sigue manual y sin selección, los vuelve a apartar. Mandarla a cobranza o quitarla del corte no suelta el inventario.',
    ],
  },
  {
    id: 'billing',
    label: 'Facturación',
    icon: 'fi fi-rr-file-invoice',
    tone: 'violet',
    points: [
      'Timbrar no mueve inventario. Los lotes siguen apartados.',
      'No se puede cancelar la orden mientras haya una factura vigente. Primero se cancela el CFDI.',
      'Cancelar la factura no devuelve la mercancía: la orden sigue viva y los lotes siguen sujetos.',
      'La factura de esa venta es del mes de la orden.',
    ],
  },
  {
    id: 'closings',
    label: 'Cierres',
    icon: 'fi fi-rr-receipt',
    tone: 'amber',
    points: [
      'El corte de caja es el cierre del dinero de la sucursal. No aparta ni suelta lotes.',
      'Enviar a cobranza mete la orden al corte abierto para que caja la cobre. Si por algún motivo no tenía lotes, ahí se apartan.',
      'Quitar de cobranza la saca del corte y la regresa a manual; los lotes se quedan.',
      'Cerrar el corte no cancela ventas ni regresa inventario.',
    ],
  },
  {
    id: 'cancellations',
    label: 'Cancelaciones',
    icon: 'fi fi-rr-cross-circle',
    tone: 'rose',
    points: [
      'Cancelar la orden devuelve la cantidad a cada lote y escribe en el kardex la entrada de reversa, con la fecha de la cancelación. La salida original se queda en el historial. La orden pasa a Cancelada.',
      'No se puede si hay una factura vigente, si ya se cobró una orden que vino de cotización, o si esa orden tiene pagos. En ese último caso hay que quitar los pagos antes.',
      'Si estaba en selección, también se cancela el trabajo de Mesa de Control.',
    ],
  },
];

import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import { FormsModule } from '@angular/forms';
import { TimeFieldComponent } from '../../../../core/components/time-field/time-field.component';
import { formatTime12 } from '../../../../core/utils/time-input.util';

@Component({
  selector: 'app-sales-order-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    MatDialogModule,
    RemoveTrailingZerosPipe,
    ApiDatePipe,
    SpinnerComponent,
    SalesOrderInvoicingTabComponent,
    SalesOrderInvoiceEmailTabComponent,
    SalesOrderDeliveriesComponent,
    SalesOrderShippingTabComponent,
    SalesOrderCreditTabComponent,
    SalesOrderControlDeskTabComponent,
    SalesOrderSubscriptionLinkComponent,
    TimeFieldComponent,
    FormsModule,
  ],
  templateUrl: './sales-order-detail-dialog.component.html',
  styleUrl: './sales-order-detail-dialog.component.scss',
  host: {
    'class': 'order-detail-dialog-container'
  }
})
export class SalesOrderDetailDialogComponent {
  readonly opening = new PdfOpening();
  order = signal<SalesOrder | null>(null);
  loadError = signal<string | null>(null);
  lineItems = signal<SalesOrderLineItem[]>([]);
  discountSummary = signal<SalesOrderDiscountSummary | null>(null);
  documents = signal<SalesOrderDocument[]>([]);
  posCollection = signal<PosSaleCollection | null>(null);
  shippingInfo = signal<SalesOrderShippingInfo | null>(null);
  /** Relación por faltante: «Faltante de OSV-x» / «Faltante en OSV-y». */
  private readonly backorderNotice = inject(BackorderNoticeService);
  backorderLinks = signal<SalesOrderBackorderLinks | null>(null);
  /** Entregas de la orden cuando tuvo reposición o producto que ya no quiso. */
  deliveries = signal<SalesOrderDeliveries | null>(null);
  readonly canEditDeliveries = computed(
    () => this.authService.hasAdminRole() || this.authService.hasPermission(SALES_ORDER_PERMISSIONS.update),
  );

  onDeliveriesChanged(): void {
    this.backorderNotice.refresh();
    this.loadOrder(true);
  }
  holdingStock = signal(false);
  loading = signal(true);
  shippingSaving = signal(false);
  refreshing = signal(false);
  activeTabIndex = signal(0);
  /** Pestaña "Resumen" (barra lateral como pestaña). Solo existe en pantallas < 1024px. */
  readonly summaryTab = -1;
  /** < 1024px: una sola columna, la barra lateral pasa a la pestaña "Resumen". */
  isCompact = signal(false);
  /** < 768px: productos como tarjetas en lugar de tabla. */
  isPhone = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  // ---------- Colores de la tabla de productos (a gusto de cada usuario) ----------
  private readonly viewColors = inject(ViewColorsService);
  readonly orderRules = inject(SalesOrderService).rules;
  private readonly remissions = inject(RemissionService);
  private readonly loadColors = effect(() => {
    if (this.orderRules().row_colors) untracked(() => this.viewColors.load('sales-order-detail').subscribe());
  });

  openConfirmation(): void {
    const order = this.order();
    if (order) openOrderConfirmation(this.dialog, { orderId: order.id, folio: order.folio });
  }

  openColors(): void {
    const data: ViewColorsDialogData = {
      view: 'sales-order-detail',
      title: 'Colores de los productos',
      columns: [
        { key: 'product', label: 'Producto' },
        { key: 'price', label: 'Precio' },
        { key: 'amount', label: 'Importe' },
        { key: 'quantity', label: 'Solicitadas' },
        { key: 'delivered', label: 'Entregadas' },
      ],
      groups: [
        { column: 'delivered', label: 'Entrega', values: ['Completo', 'Parcial', 'Sin entregar'] },
        { column: 'quantity', label: 'Cantidad', values: ['Por pesar'] },
        { column: 'price', label: 'Precio', values: ['En $0'] },
        { column: 'product', label: 'Nota', values: ['Con nota'] },
      ],
    };
    this.dialog.open(ViewColorsDialogComponent, { width: '520px', maxWidth: '95vw', autoFocus: false, data });
  }

  lineColor(item: SalesOrderLineItem, column: string): string | null {
    return this.orderRules().row_colors ? this.viewColors.cell('sales-order-detail', column, this.lineColorValues(item)) : null;
  }

  lineRowColor(item: SalesOrderLineItem): string | null {
    return this.orderRules().row_colors ? this.viewColors.row('sales-order-detail', this.lineColorValues(item)) : null;
  }

  private lineColorValues(item: SalesOrderLineItem): Record<string, string> {
    const delivered = this.getDeliveredQuantity(item);
    return {
      delivered: delivered <= 0 ? 'Sin entregar' : this.getPendingQuantity(item) > 0 ? 'Parcial' : 'Completo',
      quantity: this.isToWeigh(item) ? 'Por pesar' : '',
      price: this.getLineUnitPrice(item) > 0 ? '' : 'En $0',
      product: item.notes?.trim() ? 'Con nota' : '',
    };
  }
  private readonly contentScroll = viewChild<ElementRef<HTMLElement>>('contentScroll');
  /** Total de la orden (solicitado) para el header compacto. */
  headerTotalLabel = computed(() => {
    const order = this.order();
    if (!order) return '';
    return this.formatCurrency(
      this.parseNumber(order.requested_total ?? order.total ?? order.grand_total)
    );
  });
  /** Tono del estado general para `.lp-status[data-tone]` (header compacto y Resumen). */
  headerStatusTone = computed(() => {
    const badge = this.getStatusBadgeClass();
    if (badge === 'status-badge--success') return 'good';
    if (badge === 'status-badge--sky' || badge === 'status-badge--info') return 'info';
    if (badge === 'status-badge--warning') return 'warn';
    if (badge === 'status-badge--danger') return 'bad';
    return 'neutral';
  });
  /** Factura en texto corto ("2 facturas (1 vigente)"); null si no hay permiso o no cargó. */
  headerInvoiceFact = computed(() => {
    if (this.invoiceSummary() === null) return null;
    const invoices = this.headerInvoices();
    const total = invoices.length;
    const vigentes = countVigenteInvoices(invoices);
    if (!total) return 'Sin factura';
    if (vigentes === total) return `${total} ${total === 1 ? 'factura' : 'facturas'}`;
    return `${total} ${total === 1 ? 'factura' : 'facturas'} (${vigentes} ${vigentes === 1 ? 'vigente' : 'vigentes'})`;
  });
  /**
   * Datos secundarios del header, en una sola línea separada por " · ". Solo lleva color lo que
   * pide atención. En compacto (< 1024px) el detalle vive en la tarjeta "Estado" del Resumen.
   */
  headerFacts = computed(() => {
    if (!this.order()) return [];
    const facts: { text: string; tone?: 'good' | 'bad' | 'warn' }[] = [];
    const payment = this.getPaymentStatus().trim();
    if (payment) {
      facts.push(payment === 'Pagado' ? { text: 'Pagado', tone: 'good' } : { text: `Pago ${payment.toLowerCase()}`, tone: 'bad' });
    }
    const credit = this.creditChipLabel();
    if (credit) facts.push({ text: credit });
    const invoice = this.headerInvoiceFact();
    if (invoice) facts.push({ text: invoice });
    if (this.hasCreditNoteBadge()) facts.push({ text: 'Nota de crédito', tone: 'warn' });
    const favor = this.customerCreditAmount();
    if (favor > 0) facts.push({ text: `Saldo a favor ${this.formatPaymentCurrency(favor)}`, tone: 'good' });
    if (this.isForShipping()) {
      const route = this.order()!.logistics_route?.name;
      facts.push({ text: route ? `Envío: ${route}` : 'Para envío' });
    }
    const shipping = this.shippingInfo();
    if (shipping?.has_shipping) {
      facts.push({ text: shipping.status ? `En envío (${shipping.status})` : 'En envío' });
      // Resultado de la entrega (chofer / Retorno de unidad).
      const delivery = shipping.delivery;
      const result = delivery?.approved_status || delivery?.reported_status;
      if (result) {
        const label = { delivered: 'Entregada', partial: 'Entrega parcial', not_delivered: 'No entregada' }[result];
        facts.push({ text: delivery?.approved_status ? label : `${label} (por aprobar)` });
      }
    }
    return facts;
  });
  instructionSection = signal<InstructionFilter>('all');
  readonly instructionFilters: { id: InstructionFilter; label: string; icon: string }[] = [
    { id: 'all', label: 'Todas', icon: 'fi fi-rr-apps' },
    ...INSTRUCTION_SECTIONS.map((section) => ({
      id: section.id,
      label: section.label,
      icon: section.icon,
    })),
  ];
  visibleInstructions = computed(() => {
    const selected = this.instructionSection();
    if (selected === 'all') {
      return INSTRUCTION_SECTIONS;
    }
    return INSTRUCTION_SECTIONS.filter((section) => section.id === selected);
  });
  showDeliveredTotals = signal(false);
  regeneratingPDF = signal(false);
  reprintingTicket = signal(false);
  regeneratingTicket = signal(false);
  printingTicket = signal(false);
  showRegenerateLanguageModal = signal(false);
  selectedRegenerateLanguage = signal<SalesDocumentLanguage>('es');
  keepPreviousDocument = signal(false);

  canEditLines = computed(() => {
    const order = this.order();
    if (!order) return false;
    if (typeof order.can_edit_lines === 'boolean') {
      return order.can_edit_lines;
    }
    const status = order.general_status ?? order.status ?? '';
    if (status !== 'Creada' && status !== 'Reservada' && status !== 'En Selección') {
      return false;
    }
    return !this.isControlDeskPickingStarted(order);
  });

  canEditNotes = computed(() => {
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    return status !== 'Cancelada';
  });

  canEditSeller = computed(() => {
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    return status !== 'Cancelada';
  });

  showCancelOrderButton = computed(() => {
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    return status !== 'Cancelada';
  });

  canCancelOrder = computed(() => this.order()?.can_cancel !== false);

  cancelOrderTooltip = computed(() => {
    if (this.canCancelOrder()) {
      return 'Cancelar orden';
    }
    return this.order()?.cancel_blocked_reason || 'No se puede cancelar esta orden';
  });

  canTicketReciboActions = computed(() => !!this.posCollection());

  hasLegacyReciboDocument = computed(() =>
    this.documents().some((doc) => isLegacySalesOrderReciboType(doc.document_type_name))
  );

  canAddPayment = computed(() => {
    const order = this.order();
    if (!order) return false;
    const status = order.general_status ?? order.status;
    if (status === 'Cancelada') return false;
    const paymentStatus = this.getPaymentStatus().trim().toLowerCase();
    if (paymentStatus === 'pagado') return false;
    return this.getRemainingAmount() >= 0.01;
  });

  payments = computed(() => this.order()?.payments ?? []);

  registeringPayment = signal(false);
  deletingPaymentId = signal<string | null>(null);
  uploadingPaymentDocId = signal<string | null>(null);
  invoiceSummary = signal<string | null>(null);
  headerInvoices = signal<SalesOrderElectronicInvoice[]>([]);
  invoicesCount = signal(0);
  invoiceEmailsCount = signal(0);
  paymentComplement = signal<SalesOrderPaymentComplementStatus | null>(null);
  stampingPaymentComplement = signal(false);
  /** Ambiente único de la organización (Configuración › Razones sociales). */
  private readonly stampingEnv = inject(StampingEnvironmentService);
  readonly cepEnvironment = computed<'demo' | 'production'>(() => this.stampingEnv.environment() ?? 'demo');
  openingPaymentComplementPdf = signal(false);

  canViewInvoicingTab = computed(() =>
    this.authService.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.viewMenu) &&
    this.authService.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.read)
  );

  canStampPaymentComplement = computed(
    () =>
      this.authService.hasAdminRole() ||
      this.authService.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp),
  );

  canViewShippingTab = computed(() =>
    this.authService.hasPermission(SHIPPING_PERMISSIONS.viewDetail)
  );

  /** COM-01: clonar requiere permiso de crear; la copia nace como venta manual. */
  canCloneOrder = computed(
    () =>
      !!this.order() &&
      (this.authService.hasAdminRole() ||
        this.authService.hasPermission(SALES_ORDER_PERMISSIONS.create)),
  );

  /** COM-01: abre el alta prellenada con esta orden; todo editable y nada se guarda hasta confirmar. */
  openCloneOrder(): void {
    const order = this.order();
    if (!order) return;
    this.dialog
      .open(
        CreateSalesOrderModalComponent,
        orderCloneDialogConfig({ kind: 'sales-order', id: order.id, folio: order.folio }),
      )
      .afterClosed()
      .subscribe((created?: { id?: string }) => {
        if (created?.id) this.onOrderCloned(created.id);
      });
  }

  /** Abre en este mismo diálogo la orden relacionada por faltante. */
  openRelatedOrder(orderId: string): void {
    this.data.orderId = orderId;
    this.activeTabIndex.set(0);
    this.loadOrder();
  }

  // ── Orden por faltante: Ventas pone la fecha de entrega ──
  readonly todayIso = localIsoDate(new Date());
  readonly deliveryDateDraft = signal('');
  readonly savingDeliveryDate = signal(false);

  canSetDeliveryDate(): boolean {
    const order = this.order();
    return (
      !!order?.delivery_date_pending &&
      !['Cancelada', 'Entregada'].includes(order.general_status || '') &&
      (this.authService.hasAdminRole() || this.authService.hasPermission(SALES_ORDER_PERMISSIONS.update))
    );
  }

  /** Modificar todo en la ventana de captura (regla de la organización). */
  readonly fullEdit = computed(() => !!this.order()?.full_edit && this.canEditLines());

  readonly editLabel = computed(() => (this.fullEdit() ? 'Modificar orden' : 'Agregar producto'));

  openFullEdit(): void {
    const order = this.order();
    if (!order || !this.fullEdit()) return;
    this.dialog
      .open(CreateSalesOrderModalComponent, {
        width: '1200px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'create-purchase-order-modal',
        data: { editOrderId: order.id },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result?.edited) this.loadOrder(true);
      });
  }

  /** Editor de fecha y hora de entrega (la orden ya salió de captura pero falta entregarla). */
  readonly scheduleOpen = signal(false);
  readonly deliveryTimeDraft = signal('');

  canEditSchedule(): boolean {
    const order = this.order();
    return (
      !!order?.full_edit &&
      !['Cancelada', 'Entregada', 'Entregada parcial', 'No entregada'].includes(order.general_status || '') &&
      (this.authService.hasAdminRole() || this.authService.hasPermission(SALES_ORDER_PERMISSIONS.update))
    );
  }

  openSchedule(): void {
    const order = this.order();
    if (!order) return;
    this.deliveryDateDraft.set(String(order.expected_delivery_date || '').slice(0, 10));
    this.deliveryTimeDraft.set(String(order.expected_delivery_time || '').slice(0, 5));
    this.scheduleOpen.set(true);
  }

  deliveryTimeLabel(): string {
    return formatTime12(this.order()?.expected_delivery_time);
  }

  saveSchedule(): void {
    const order = this.order();
    const date = this.deliveryDateDraft();
    if (!order || !date || this.savingDeliveryDate()) return;
    this.savingDeliveryDate.set(true);
    this.salesOrderService.setDeliveryDate(order.id, date, this.deliveryTimeDraft() || null).subscribe({
      next: () => {
        this.savingDeliveryDate.set(false);
        this.scheduleOpen.set(false);
        this.deliveryDateDraft.set('');
        this.toast.success(`Entrega de ${order.folio} actualizada.`);
        this.loadOrder(true);
      },
      error: (err) => {
        this.savingDeliveryDate.set(false);
        this.toast.error(err?.error?.message || err?.message || 'No se pudo guardar la entrega.');
      },
    });
  }

  saveDeliveryDate(): void {
    const order = this.order();
    const date = this.deliveryDateDraft();
    if (!order || !date || this.savingDeliveryDate()) return;
    this.savingDeliveryDate.set(true);
    this.salesOrderService.setDeliveryDate(order.id, date).subscribe({
      next: () => {
        this.savingDeliveryDate.set(false);
        this.deliveryDateDraft.set('');
        this.toast.success(`Fecha de entrega de ${order.folio} guardada.`);
        this.backorderNotice.refresh();
        this.loadOrder();
      },
      error: (err) => {
        this.savingDeliveryDate.set(false);
        this.toast.error(err?.error?.message || err?.message || 'No se pudo guardar la fecha.');
      },
    });
  }

  /** Creada que pasa por Mesa de Control: se puede intentar apartar ya. */
  canHoldStock(): boolean {
    const order = this.order();
    return !!order && order.general_status === 'Creada' && !!order.requires_selection_assembly;
  }

  holdStock(): void {
    const order = this.order();
    if (!order || this.holdingStock()) return;
    this.holdingStock.set(true);
    this.salesOrderService.holdStock(order.id).subscribe({
      next: (result) => {
        this.holdingStock.set(false);
        if (result.fully_held) this.toast.success(`${result.folio} quedó Reservada y pasó a Mesa de Control.`);
        else this.toast.info('Todavía no alcanza el inventario: se apartó lo que había.');
        this.loadOrder(true);
      },
      error: (error: { message?: string }) => {
        this.holdingStock.set(false);
        this.toast.error(error?.message || 'No se pudo apartar el inventario.');
      },
    });
  }

  /** Abre la orden recién clonada en este mismo diálogo. */
  onOrderCloned(newOrderId: string): void {
    this.data.orderId = newOrderId;
    this.activeTabIndex.set(0);
    this.loadOrder();
  }

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: { orderId: string },
    private dialogRef: MatDialogRef<SalesOrderDetailDialogComponent>,
    private dialog: MatDialog,
    private salesOrderService: SalesOrderService,
    private fiscalConfigService: FiscalConfigurationService,
    private router: Router,
    private taxCalculator: TaxCalculatorService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    private receiptPrintService: PosReceiptPrintService,
    private authService: AuthService,
    private invoiceService: SalesOrderInvoiceService
  ) {
    void this.stampingEnv.load();
    this.watchViewport();
    // En una sola columna el scroll es único: al cambiar de pestaña se vuelve arriba.
    effect(() => {
      this.activeTabIndex();
      const el = untracked(() => this.contentScroll()?.nativeElement);
      if (el && untracked(() => this.isCompact())) {
        el.scrollTop = 0;
      }
    });
    this.loadOrder();
  }

  /** Sigue el ancho de pantalla para el layout de una columna y las tarjetas de productos. */
  private watchViewport(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const compactQuery = window.matchMedia('(max-width: 1023.98px)');
    const phoneQuery = window.matchMedia('(max-width: 767.98px)');
    const sync = () => {
      this.isCompact.set(compactQuery.matches);
      this.isPhone.set(phoneQuery.matches);
      // "Resumen" no existe en escritorio: si estaba activa, se regresa a Productos.
      if (!compactQuery.matches && this.activeTabIndex() === this.summaryTab) {
        this.activeTabIndex.set(0);
      }
    };
    sync();
    compactQuery.addEventListener('change', sync);
    phoneQuery.addEventListener('change', sync);
    this.destroyRef.onDestroy(() => {
      compactQuery.removeEventListener('change', sync);
      phoneQuery.removeEventListener('change', sync);
    });
  }

  /** Cantidad pendiente de entregar de una línea (nunca negativa). */
  getPendingQuantity(item: SalesOrderLineItem): number {
    return Math.max(this.getRequestedQuantity(item) - this.getDeliveredQuantity(item), 0);
  }

  loadOrder(silent = false): void {
    if (!this.data?.orderId) {
      this.loading.set(false);
      this.loadError.set('No se recibió la orden para abrir el detalle.');
      return;
    }
    if (!silent) {
      this.loading.set(true);
      this.loadError.set(null);
    } else {
      this.refreshing.set(true);
    }
    this.salesOrderService.getOrderDetailById(this.data.orderId).subscribe({
      next: (payload) => {
        if (!payload?.header) {
          this.order.set(null);
          this.loading.set(false);
          this.refreshing.set(false);
          this.loadError.set('No se pudo abrir el detalle de la orden.');
          return;
        }
        this.loadError.set(null);
        this.order.set(payload.header);
        this.discountSummary.set(
          payload?.discount_summary ?? payload?.header?.discount_summary ?? null
        );
        this.lineItems.set(payload?.line_items || payload?.header?.line_items || []);
        this.documents.set(payload?.documents || payload?.header?.documents || []);
        this.posCollection.set(payload?.pos_collection ?? payload?.header?.pos_collection ?? null);
        this.shippingInfo.set(
          payload?.shipping ?? payload?.header?.shipping ?? null
        );
        this.backorderLinks.set(payload?.backorder_links ?? null);
        this.deliveries.set(payload?.redeliveries ?? null);
        this.loading.set(false);
        this.refreshing.set(false);
        this.loadInvoiceSummaryIfAllowed();
        this.loadPaymentComplement();
      },
      error: (error: { message?: string }) => {
        this.loading.set(false);
        this.refreshing.set(false);
        if (!silent) {
          this.order.set(null);
          this.loadError.set(error?.message || 'No se pudo abrir el detalle de la orden.');
        }
      }
    });
  }

  refreshOrder(): void {
    if (this.refreshing() || this.loading()) return;
    this.loadOrder(true);
  }

  close(): void {
    this.dialogRef.close(true);
  }

  openEditLineItem(item: SalesOrderLineItem): void {
    const order = this.order();
    if (!order || !item.id || !this.canEditLines()) return;
    if (this.fullEdit()) {
      this.openFullEdit();
      return;
    }

    this.dialog
      .open(EditSalesOrderLineDialogComponent, {
        width: '640px',
        maxWidth: '95vw',
        panelClass: 'po-line-dialog-panel',
        autoFocus: 'first-tabbable',
        data: {
          orderId: order.id,
          folio: order.folio,
          currency: this.getPaymentCurrency(),
          lineItem: item,
          ivaEnabled: this.ivaEnabled(),
          iepsEnabled: this.iepsEnabled(),
        },
      })
      .afterClosed()
      .subscribe((updated: SalesOrderDetailPayload | undefined) => {
        if (!updated) return;
        this.applyLineMutation(updated);
        this.toast.success('Línea actualizada');
      });
  }

  confirmDeleteLineItem(item: SalesOrderLineItem): void {
    const order = this.order();
    if (!order || !item.id || !this.canEditLines()) return;

    const name = item.product?.name || 'este producto';
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        data: {
          title: 'Eliminar producto',
          message: `¿Eliminar ${name} de esta orden? Se recalcularán los totales.`,
          type: 'danger',
          text_accept: 'Eliminar',
          text_cancel: 'Cancelar',
        },
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.salesOrderService.deleteLineItem(order.id, String(item.id)).subscribe({
          next: (updated) => {
            this.applyLineMutation(updated);
            this.toast.success('Producto eliminado');
          },
          error: (error: Error) => {
            this.toast.error(error?.message || 'No se pudo eliminar la línea');
          },
        });
      });
  }

  openAddLineItem(): void {
    const order = this.order();
    if (!order || !this.canEditLines()) return;
    if (this.fullEdit()) {
      this.openFullEdit();
      return;
    }

    const fiscalId = order.fiscal_configuration_id || order.fiscal_configuration?.id;
    const branchId = order.billing_branch_id || order.billing_branch?.id;
    if (!fiscalId || !branchId) {
      this.toast.error('La orden no tiene razón social o sucursal');
      return;
    }

    this.dialog
      .open(AddSalesOrderLineDialogComponent, {
        width: '700px',
        maxWidth: '95vw',
        panelClass: 'po-line-dialog-panel',
        autoFocus: 'first-tabbable',
        data: {
          orderId: order.id,
          folio: order.folio,
          currency: this.getPaymentCurrency(),
          fiscal_configuration_id: fiscalId,
          billing_branch_id: branchId,
          sale_scope: order.sale_scope || 'inventory',
          ivaEnabled: this.ivaEnabled(),
          iepsEnabled: this.iepsEnabled(),
        },
      })
      .afterClosed()
      .subscribe((updated: SalesOrderDetailPayload | undefined) => {
        if (!updated) return;
        this.applyLineMutation(updated);
        this.toast.success('Producto agregado');
      });
  }

  private applyLineMutation(updated: SalesOrderDetailPayload): void {
    if (!updated?.header || !Array.isArray(updated.line_items)) {
      this.loadOrder(true);
      return;
    }

    const current = this.order();
    this.order.set({
      ...current,
      ...updated.header,
      payments: updated.payments ?? updated.header.payments ?? current?.payments,
      payments_summary:
        updated.payments_summary ?? updated.header.payments_summary ?? current?.payments_summary,
      discount_summary:
        updated.discount_summary ?? updated.header.discount_summary ?? current?.discount_summary,
    });
    this.lineItems.set(updated.line_items);
    this.discountSummary.set(
      updated.discount_summary ?? updated.header.discount_summary ?? this.discountSummary()
    );
    if (updated.documents) {
      this.documents.set(updated.documents);
    }
    if (updated.pos_collection !== undefined) {
      this.posCollection.set(updated.pos_collection ?? null);
    }
    if (updated.shipping !== undefined) {
      this.shippingInfo.set(updated.shipping ?? null);
    }
  }

  openNotesEditor(): void {
    const order = this.order();
    if (!order || !this.canEditNotes()) {
      return;
    }

    this.dialog
      .open(SalesOrderNotesDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: 'textarea',
        data: {
          orderId: order.id,
          notes: order.notes ?? '',
          folio: order.folio,
        },
      })
      .afterClosed()
      .subscribe((result: SalesOrderNotesDialogResult | undefined) => {
        if (!result?.saved) {
          return;
        }

        this.order.update((current) =>
          current ? { ...current, notes: result.notes ?? undefined } : current
        );
        this.toast.success(
          result.notes
            ? 'Notas actualizadas. Se regeneró el PDF y el ticket si existía.'
            : 'Notas eliminadas. Se regeneró el PDF y el ticket si existía.',
        );
      });
  }

  isForShipping(): boolean {
    return isForShippingFlag(this.order()?.for_shipping);
  }

  canToggleForShipping(): boolean {
    const order = this.order();
    return !!order && order.general_status !== 'Cancelada' && !this.shippingSaving();
  }

  canEditLogistics(): boolean {
    const status = this.order()?.general_status;
    return !!status && status !== 'Cancelada' && status !== 'En Camino' && status !== 'En camión';
  }

  reassignRoute(): void {
    const order = this.order();
    if (!order || !this.canEditLogistics()) return;
    this.salesOrderService.getCreationSettings().subscribe((settings) => {
      this.dialog
        .open(AssignClientRouteModalComponent, {
          width: '440px',
          maxWidth: '95vw',
          panelClass: 'assign-route-dialog',
          autoFocus: false,
          data: {
            customerId: order.customer_id,
            routes: settings.routes,
            selectedRouteId: order.route_id,
            saveAsDefault: false,
          },
        })
        .afterClosed()
        .subscribe((result) => {
          if (!result?.route_id) return;
          this.salesOrderService
            .setForShipping(order.id, true, {
              route_id: result.route_id,
              estimated_delivery_date: order.estimated_delivery_date || null,
            })
            .subscribe({
              next: () => {
                this.toast.success('Ruta actualizada');
                this.loadOrder(true);
              },
              error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo asignar la ruta')),
            });
        });
    });
  }

  toggleForShipping(): void {
    const order = this.order();
    if (!order || !this.canToggleForShipping()) return;
    const next = !this.isForShipping();
    this.shippingSaving.set(true);
    this.salesOrderService.setForShipping(order.id, next).subscribe({
      next: () => {
        this.shippingSaving.set(false);
        this.toast.success(next ? 'Orden marcada para envío' : 'La orden queda en mostrador');
        this.loadOrder(true);
      },
      error: (error) => {
        this.shippingSaving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cambiar el envío'));
      },
    });
  }

  sendOrderToCollection(): void {
    const order = this.order();
    if (!order?.can_send_to_collection) return;
    this.salesOrderService.sendToCollection(order.id).subscribe({
      next: () => {
        this.toast.success('La orden quedó en el corte abierto para cobro');
        this.loadOrder(true);
      },
      error: (err) => this.toast.error(err?.error?.message || err?.message || 'No se pudo enviar a cobranza'),
    });
  }

  withdrawOrderFromCollection(): void {
    const order = this.order();
    if (!order?.can_withdraw_from_collection) return;
    this.salesOrderService.withdrawFromCollection(order.id).subscribe({
      next: () => {
        this.toast.success('La orden salió de cobranza. Sigue sin cobro.');
        this.loadOrder(true);
      },
      error: (err) => this.toast.error(err?.error?.message || err?.message || 'No se pudo quitar de cobranza'),
    });
  }

  advanceFolioLabel(invoice: { series?: string | null; folio?: string | null }): string {
    const parts = [invoice.series, invoice.folio].filter((part) => !!part?.trim());
    return parts.join('-') || 'Sin folio';
  }

  openAdvanceInvoice(): void {
    const order = this.order();
    if (!order?.can_stamp_advance) return;
    const base = Math.max(
      Number(order.subtotal || 0) - Number(order.discount_total || 0) - Number(order.global_discount_amount || 0),
      0,
    );
    const taxable = base || Number(order.total || 0);
    const iva = taxable > 0 ? Math.round((Number(order.iva_total || 0) / taxable) * 10000) / 100 : 8;
    const ivaPct = Math.abs(iva - 8) < 0.3 ? 8 : Math.abs(iva - 16) < 0.3 ? 16 : iva;
    this.dialog
      .open(AdvanceInvoiceDialogComponent, {
        width: '640px',
        maxWidth: '95vw',
        panelClass: 'advance-invoice-dialog-panel',
        autoFocus: false,
        data: {
          mode: 'stamp',
          source: 'sales_order',
          documentId: order.id,
          folio: order.folio,
          defaultBase: Number(base.toFixed(2)),
          defaultTotal: Number(order.total || 0),
          defaultIva: ivaPct,
          customer: {
            fiscal_rfc: order.customer?.fiscal_rfc,
            fiscal_person_type: order.customer?.fiscal_person_type,
            is_walk_in: order.customer_summary?.is_walk_in,
          },
        },
      })
      .afterClosed()
      .subscribe((stamped) => {
        if (!stamped) return;
        this.toast.success('Factura de anticipo timbrada');
        this.loadOrder(true);
      });
  }

  openCancelOrderDialog(): void {
    const order = this.order();
    if (!order || !this.showCancelOrderButton() || !this.canCancelOrder()) {
      return;
    }

    this.dialog
      .open(SalesOrderCancelDialogComponent, {
        width: '420px',
        maxWidth: '95vw',
        autoFocus: false,
        data: {
          orderId: order.id,
          folio: order.folio,
          restoresQuotation: !!order.converted_from_quotation_id,
        },
      })
      .afterClosed()
      .subscribe((result: SalesOrderCancelDialogResult | undefined) => {
        if (!result) {
          return;
        }

        if ('blockedCfdi' in result && result.blockedCfdi) {
          const hint = result.message.includes('Facturación')
            ? result.message
            : `${result.message} Cancélala en el tab Facturación.`;
          this.toast.error(hint);
          this.activeTabIndex.set(4);
          return;
        }

        if ('cancelled' in result && result.cancelled) {
          const folio = order.folio || order.id.substring(0, 8);
          this.toast.success(`Orden ${folio} cancelada`);
          this.loadOrder(true);
        }
      });
  }

  openSellerEditor(mode: SalesOrderSellerDialogMode = 'seller'): void {
    const order = this.order();
    if (!order || !this.canEditSeller()) {
      return;
    }

    const current =
      mode === 'assignedSeller' ? order.assigned_seller_user : order.seller_user;

    this.dialog
      .open(SalesOrderSellerDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: 'select',
        data: {
          orderId: order.id,
          folio: order.folio,
          mode,
          currentSellerId: current?.id ?? null,
          currentSeller: current ?? null,
        },
      })
      .afterClosed()
      .subscribe((result: SalesOrderSellerDialogResult | undefined) => {
        if (!result?.saved) {
          return;
        }

        this.order.update((currentOrder) => {
          if (!currentOrder) return currentOrder;
          return {
            ...currentOrder,
            seller_user:
              result.seller_user !== undefined ? result.seller_user : currentOrder.seller_user,
            assigned_seller_user:
              result.assigned_seller_user !== undefined
                ? result.assigned_seller_user
                : currentOrder.assigned_seller_user,
          };
        });
        this.toast.success(
          mode === 'assignedSeller' ? 'Comisionado actualizado' : 'Vendedor actualizado'
        );
      });
  }

  getSellerDisplayName(): string {
    const seller = this.order()?.seller_user;
    if (!seller) {
      return 'Sin vendedor';
    }
    return formatPosUserName(seller);
  }

  getAssignedSellerDisplayName(): string {
    const seller = this.order()?.assigned_seller_user;
    if (!seller) {
      return 'Sin comisionado';
    }
    return formatPosUserName(seller);
  }

  getCorroboratedByLabel(): string {
    const user = this.order()?.corroborated_by_user;
    if (!user) return '—';
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    return name || user.email || '—';
  }

  controlDesk() {
    return this.order()?.control_desk ?? null;
  }

  controlDeskProgressLabel(): string {
    const progress = this.controlDesk()?.progress;
    const done = progress?.warehouses_done ?? 0;
    const total = progress?.warehouses_total ?? 0;
    return `${done}/${total} almacenes`;
  }

  isControlDeskPickingStarted(order = this.order()): boolean {
    const desk = order?.control_desk;
    if (!desk) return false;
    if (desk.status && desk.status !== 'released') return true;
    return (desk.progress?.warehouses_done ?? 0) > 0;
  }

  goToControlDesk(): void {
    const jobId = this.controlDesk()?.job_id;
    if (!jobId) return;
    this.dialogRef.close(true);
    void this.router.navigate(['/warehouse-control'], {
      queryParams: { jobId },
    });
  }

  parseNumber(value: number | string | undefined | null): number {
    if (value === null || value === undefined) return 0;
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  formatCurrency(value: number | string | undefined | null): string {
    return this.taxCalculator.formatCurrency(this.parseNumber(value));
  }

  formatLongDate(value?: string | null): string {
    return formatApiDate(value, 'long');
  }

  formatShortDate(value?: string | null): string {
    return formatApiDate(value, 'month-day');
  }

  hasLineDiscount(): boolean {
    return this.getLineDiscountAmount() > 0.009;
  }

  hasGlobalDiscount(): boolean {
    return this.getGlobalDiscountAmount() > 0.009;
  }

  globalDiscountLabel(): string {
    const name = this.discountSummary()?.global_discount?.discount_name?.trim();
    return name ? `Desc. global (${name})` : 'Desc. global';
  }

  getDisplayedLineDiscount(): string {
    return this.formatCurrency(-this.getLineDiscountAmount());
  }

  getDisplayedGlobalDiscount(): string {
    return this.formatCurrency(-this.getGlobalDiscountAmount());
  }

  toggleTotals(showDelivered: boolean): void {
    this.showDeliveredTotals.set(showDelivered);
  }

  getTotalColor(): string {
    return this.showDeliveredTotals() ? 'totals-value-total--delivered' : 'totals-value-total--requested';
  }

  getDisplayedSubtotal(): string {
    return this.formatCurrency(this.getTotalsSnapshot().subtotal);
  }

  private getLineDiscountAmount(): number {
    const summary = this.discountSummary();
    if (summary) {
      return this.parseNumber(summary.line_discount_total);
    }

    const order = this.order();
    if (!order) {
      return 0;
    }

    const totalDiscount = this.parseNumber(
      this.showDeliveredTotals()
        ? order.delivered_discount_total ?? order.discount_total
        : order.requested_discount_total ?? order.discount_total
    );
    const globalDiscount = this.parseNumber(order.global_discount_amount);
    return Math.max(totalDiscount - globalDiscount, 0);
  }

  private getGlobalDiscountAmount(): number {
    const summary = this.discountSummary();
    if (summary) {
      return this.parseNumber(summary.global_discount_amount);
    }

    return this.parseNumber(this.order()?.global_discount_amount);
  }

  getDisplayedIva(): string {
    return this.formatCurrency(this.getTotalsSnapshot().iva);
  }

  getDisplayedIeps(): string {
    return this.formatCurrency(this.getTotalsSnapshot().ieps);
  }

  hasDisplayedIeps(): boolean {
    return this.iepsEnabled() && this.getTotalsSnapshot().ieps > 0;
  }

  ivaEnabled(): boolean {
    return isFiscalFlagOn(this.order()?.fiscal_configuration?.iva_enabled, true);
  }

  iepsEnabled(): boolean {
    return isFiscalFlagOn(this.order()?.fiscal_configuration?.ieps_enabled, true);
  }

  hasLineIvaColumn(): boolean {
    if (!this.ivaEnabled()) return false;
    return this.lineItems().some(
      (item) => this.parseNumber(item.iva_percentage) > 0 || this.parseNumber(item.line_iva) > 0
    );
  }

  hasLineIepsColumn(): boolean {
    if (!this.iepsEnabled()) return false;
    return this.lineItems().some(
      (item) => this.parseNumber(item.ieps_percentage) > 0 || this.parseNumber(item.line_ieps) > 0
    );
  }

  hasLineTax(item: SalesOrderLineItem): boolean {
    return this.getLineIvaAmount(item) > 0 || this.getLineIepsAmount(item) > 0;
  }

  /** La descripción del catálogo a veces copia el nombre. No se muestra si es el mismo texto. */
  lineProductDescription(item: SalesOrderLineItem): string {
    const name = String(item.product?.name || '').trim();
    const description = String(item.product?.description || '').trim();
    if (!description || description.toLowerCase() === name.toLowerCase()) {
      return '';
    }
    return description;
  }

  getLineUnitPrice(item: SalesOrderLineItem): number {
    return this.parseNumber(item.unit_price);
  }

  getLineSubtotal(item: SalesOrderLineItem): number {
    if (item.line_subtotal != null && item.line_subtotal !== '') {
      return this.parseNumber(item.line_subtotal);
    }
    return this.parseNumber(item.quantity) * this.parseNumber(item.unit_price);
  }

  getLineIvaPercent(item: SalesOrderLineItem): number {
    return this.parseNumber(item.iva_percentage);
  }

  getLineIvaAmount(item: SalesOrderLineItem): number {
    if (item.line_iva != null && item.line_iva !== '') {
      return this.parseNumber(item.line_iva);
    }
    const taxable = Math.max(
      this.getLineSubtotal(item) - this.parseNumber(item.line_discount_amount),
      0
    );
    return taxable * (this.getLineIvaPercent(item) / 100);
  }

  getLineIepsPercent(item: SalesOrderLineItem): number {
    return this.parseNumber(item.ieps_percentage);
  }

  getLineIepsAmount(item: SalesOrderLineItem): number {
    if (item.line_ieps != null && item.line_ieps !== '') {
      return this.parseNumber(item.line_ieps);
    }
    const taxable = Math.max(
      this.getLineSubtotal(item) - this.parseNumber(item.line_discount_amount),
      0
    );
    return taxable * (this.getLineIepsPercent(item) / 100);
  }

  getProductsColspan(): number {
    let count = this.order()?.sale_scope === 'services' ? 4 : 5;
    if (this.hasLineIvaColumn()) count += 1;
    if (this.hasLineIepsColumn()) count += 1;
    if (this.canEditLines() && !this.fullEdit()) count += 1;
    return count;
  }

  formatAmount(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(this.parseNumber(value));
  }

  formatUnitPrice(value: number | string | null | undefined): string {
    return formatUnitAmount(value);
  }

  getDisplayedTotal(): string {
    return this.formatCurrency(this.getTotalsSnapshot().total);
  }

  /** Se pidió sin cantidad: la captura el almacén al surtir. */
  isToWeigh(item: SalesOrderLineItem): boolean {
    return !!this.order()?.full_edit && this.getRequestedQuantity(item) === 0;
  }

  getRequestedQuantity(item: SalesOrderLineItem): number {
    return this.parseNumber(item.quantity);
  }

  /** Peso real distinto a lo pedido: devuelve lo que pidió el cliente (5) para mostrar "pidió 5". */
  getWeighedOrderedQuantity(item: SalesOrderLineItem): number | null {
    if (item.quantity_ordered == null || item.quantity_ordered === '') return null;
    const ordered = this.parseNumber(item.quantity_ordered);
    return Math.abs(ordered - this.getRequestedQuantity(item)) > 0.0005 ? ordered : null;
  }

  /** Entregadas solo cuenta cuando la orden ya salió al cliente; antes lo asignado es inventario reservado. */
  getDeliveredQuantity(item: SalesOrderLineItem): number {
    const status = this.order()?.general_status;
    if (status !== 'Surtida' && status !== 'Entregada' && status !== 'Entregada parcial') return 0;
    const allocations = Array.isArray(item.batch_allocations) ? item.batch_allocations : [];
    if (allocations.length > 0) {
      return allocations.reduce(
        (sum, allocation) => sum + this.parseNumber(allocation?.quantity_allocated),
        0
      );
    }
    if (this.order()?.general_status === 'Surtida') {
      return this.getRequestedQuantity(item);
    }
    return 0;
  }

  getTotalsSnapshot(): {
    subtotal: number;
    discount: number;
    iva: number;
    ieps: number;
    total: number;
  } {
    const order = this.order();
    if (!order) {
      return { subtotal: 0, discount: 0, iva: 0, ieps: 0, total: 0 };
    }

    if (!this.showDeliveredTotals()) {
      return {
        subtotal: this.parseNumber(order.requested_subtotal ?? order.subtotal),
        discount: this.parseNumber(order.requested_discount_total ?? order.discount_total),
        iva: this.parseNumber(order.requested_iva_total ?? order.iva_total),
        ieps: this.parseNumber(order.requested_ieps_total ?? order.ieps_total),
        total: this.parseNumber(order.requested_total ?? order.total ?? order.grand_total)
      };
    }

    const hasDeliveredHeader =
      order.delivered_subtotal != null ||
      order.delivered_total != null ||
      order.delivered_iva_total != null;

    if (hasDeliveredHeader) {
      return {
        subtotal: this.parseNumber(order.delivered_subtotal ?? order.subtotal),
        discount: this.parseNumber(order.delivered_discount_total ?? order.discount_total),
        iva: this.parseNumber(order.delivered_iva_total ?? order.iva_total),
        ieps: this.parseNumber(order.delivered_ieps_total ?? order.ieps_total),
        total: this.parseNumber(order.delivered_total ?? order.total ?? order.grand_total)
      };
    }

    return this.computeDeliveredTotalsFromLines();
  }

  private computeDeliveredTotalsFromLines(): {
    subtotal: number;
    discount: number;
    iva: number;
    ieps: number;
    total: number;
  } {
    let subtotal = 0;
    let discount = 0;
    let iva = 0;
    let ieps = 0;

    for (const item of this.lineItems()) {
      const ratio = this.getLineDeliveryRatio(item);
      if (ratio <= 0) continue;

      const qty = this.getRequestedQuantity(item);
      const unit = this.parseNumber(item.unit_price);
      const gross = unit * qty * ratio;
      const discountPct = this.parseNumber(item.discount_percentage);
      const lineDiscount = gross * (discountPct / 100);
      const discounted = Math.max(gross - lineDiscount, 0);
      const lineIva = discounted * (this.parseNumber(item.iva_percentage) / 100);
      const lineIeps = discounted * (this.parseNumber(item.ieps_percentage) / 100);

      subtotal += discounted;
      discount += lineDiscount;
      iva += lineIva;
      ieps += lineIeps;
    }

    return {
      subtotal,
      discount,
      iva,
      ieps,
      total: subtotal + iva + ieps
    };
  }

  private getLineDeliveryRatio(item: SalesOrderLineItem): number {
    const requested = this.getRequestedQuantity(item);
    if (requested <= 0) return 0;
    return Math.min(this.getDeliveredQuantity(item) / requested, 1);
  }

  getStatusBadgeClass(): string {
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    if (status === 'Surtida' || status === 'Entregada') return 'status-badge--success';
    if (status === 'Entregada parcial') return 'status-badge--warning';
    if (status === 'No entregada') return 'status-badge--danger';
    if (status === 'Lista para entrega' || status === 'Lista para envío' || status === 'En Camino' || status === 'En camión') return 'status-badge--sky';
    if (status === 'Creada' || status === 'Reservada') return 'status-badge--info';
    if (status === 'En Selección') return 'status-badge--warning';
    if (status === 'Cancelada') return 'status-badge--danger';
    return 'status-badge--neutral';
  }

  getOrderTotalForPayments(): number {
    const order = this.order();
    if (!order) return 0;
    const summary = order.payments_summary;
    if (summary?.order_total != null) {
      return this.parseNumber(summary.order_total);
    }
    if (summary) {
      const paid = this.parseNumber(summary.amount_paid);
      const pending = this.parseNumber(summary.amount_pending);
      return Math.max(paid + pending, 0);
    }
    return this.parseNumber(order.requested_total ?? order.total ?? order.grand_total);
  }

  getPaidAmount(): number {
    const order = this.order();
    if (order?.payments_summary) {
      return this.parseNumber(order.payments_summary.amount_paid);
    }
    return (order?.payments ?? []).reduce((sum, p) => sum + this.parseNumber(p.amount), 0);
  }

  getRemainingAmount(): number {
    const order = this.order();
    if (!order) return 0;
    if (order.payments_summary) {
      return Math.max(this.parseNumber(order.payments_summary.amount_pending), 0);
    }
    return Math.max(this.getOrderTotalForPayments() - this.getPaidAmount(), 0);
  }

  creditNotesAmount(): number {
    return Math.max(this.parseNumber(this.order()?.payments_summary?.credit_notes_total), 0);
  }

  customerCreditAmount(): number {
    return Math.max(this.parseNumber(this.order()?.payments_summary?.customer_credit), 0);
  }

  hasCreditNoteBadge(): boolean {
    return this.headerInvoices().some(
      (invoice) => this.isHeaderInvoiceVigente(invoice) && this.isHeaderEgress(invoice),
    );
  }

  private isHeaderEgress(invoice: SalesOrderElectronicInvoice): boolean {
    return (
      invoice.tipo_comprobante === 'E' ||
      invoice.invoice_role === 'credit_note' ||
      invoice.invoice_role === 'advance_application'
    );
  }

  private isHeaderInvoiceVigente(invoice: SalesOrderElectronicInvoice): boolean {
    const sat = (invoice.sat_status || '').toLowerCase();
    if (sat.includes('cancelad')) return false;
    if (sat.includes('vigente')) return true;
    const stamp = (invoice.stamp_status || '').toLowerCase();
    return stamp === 'stamped' || stamp === 'cancel_pending' || stamp === 'cancel_error';
  }

  getPaidPercent(): number {
    const total = this.getOrderTotalForPayments();
    if (total <= 0) return 0;
    return Math.min((this.getPaidAmount() / total) * 100, 100);
  }

  getPaymentCurrency(): SalesOrderPaymentCurrency {
    const currency = this.order()?.payments_summary?.currency;
    return currency === 'USD' ? 'USD' : 'MXN';
  }

  documentCurrency(): SalesOrderPaymentCurrency {
    return this.order()?.currency === 'USD' ? 'USD' : 'MXN';
  }

  orderCurrencyLabel(): string {
    return this.documentCurrency() === 'USD' ? 'Esta orden es en USD' : 'Esta orden es en MXN';
  }

  exchangeRateText(): string {
    const rate = Number(this.order()?.exchange_rate);
    return rate > 0 ? rate.toFixed(4) : '';
  }

  usdInvoiceTotal(): string {
    const total = this.parseNumber(this.getTotalsSnapshot().total);
    const rate = Number(this.order()?.exchange_rate);
    if (!(rate > 0)) return '—';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(total / rate);
  }

  showPaymentComplementCard(): boolean {
    const status = this.paymentComplement();
    if (!this.canViewInvoicingTab() || !status) return false;
    return status.paid || !!status.payment_complement;
  }

  cepEnvironmentMismatch(): boolean {
    const related = this.paymentComplement()?.related_environment;
    return !!related && related !== this.cepEnvironment();
  }

  generatePaymentComplement(): void {
    if (
      !this.canStampPaymentComplement() ||
      !this.paymentComplement()?.can_generate ||
      this.stampingPaymentComplement()
    ) {
      return;
    }
    const environment = this.cepEnvironment();
    this.stampingPaymentComplement.set(true);
    this.invoiceService.stampPaymentComplement(this.data.orderId, environment).subscribe({
      next: () => {
        this.stampingPaymentComplement.set(false);
        this.toast.success(environment === 'demo' ? 'CEP de prueba timbrado' : 'CEP timbrado');
        this.loadPaymentComplement();
        this.loadInvoiceSummaryIfAllowed();
      },
      error: (error) => {
        this.stampingPaymentComplement.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo timbrar el CEP'), {
          duration: 12000,
        });
      },
    });
  }

  openPaymentComplementPdf(): void {
    const complement = this.paymentComplement()?.payment_complement;
    if (!complement?.id || this.openingPaymentComplementPdf()) return;
    this.openingPaymentComplementPdf.set(true);
    this.invoiceService.getInvoicePdf(this.data.orderId, complement.id).subscribe({
      next: (response) => {
        this.openingPaymentComplementPdf.set(false);
        if (!response.signedUrl) {
          this.toast.error('No se recibió la URL del PDF');
          return;
        }
        openInvoicePdfViewer(this.dialog, response.signedUrl, 'Complemento de pago');
      },
      error: (error) => {
        this.openingPaymentComplementPdf.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir el PDF del CEP'));
      },
    });
  }

  downloadPaymentComplementXml(): void {
    const complement = this.paymentComplement()?.payment_complement;
    if (!complement?.id) return;
    this.invoiceService.getInvoiceXml(this.data.orderId, complement.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${complement.uuid || 'cep'}.xml`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (error) => {
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo descargar el XML del CEP'));
      },
    });
  }

  private loadPaymentComplement(): void {
    if (
      !this.canViewInvoicingTab() ||
      this.getPaymentStatus() !== 'Pagado' ||
      this.getOrderTotalForPayments() <= 0
    ) {
      this.paymentComplement.set(null);
      return;
    }
    this.invoiceService.getPaymentComplement(this.data.orderId).subscribe({
      next: (status) => {
        this.paymentComplement.set(status);
      },
      error: () => this.paymentComplement.set(null),
    });
  }

  getPaymentStatus(): string {
    const order = this.order();
    return String(
      order?.payments_summary?.payment_status ?? order?.payment_status ?? 'Pendiente'
    );
  }

  creditChipLabel(): string {
    const order = this.order();
    return salesOrderCreditChipLabel({
      is_credit: order?.is_credit,
      payment_status: this.getPaymentStatus() as SalesOrder['payment_status'],
    });
  }

  collectionChannelLabel(): string {
    return salesOrderCollectionChannelLabel(this.order());
  }

  paymentMethodHeaderLabel(): string {
    return salesOrderHeaderPaymentMethodLabel(this.order());
  }

  paymentCardTitle(): string {
    const channel = salesOrderCollectionChannel(this.order());
    if (channel === 'pos_cobranza') {
      return 'COBRO POS';
    }
    if (channel === 'manual') {
      return 'COBRO MANUAL';
    }
    if (channel === 'mixed') {
      return 'COBRO';
    }
    return 'FORMA DE PAGO';
  }

  hasManualPaymentCard(): boolean {
    if (this.posCollection()) {
      return false;
    }
    if (salesOrderCollectionChannel(this.order())) {
      return true;
    }
    const method = this.paymentMethodHeaderLabel();
    if (method && method !== 'Sin cobro') {
      return true;
    }
    return this.paymentCardLines().length > 0;
  }

  manualPaymentNotes(): string[] {
    const seen = new Set<string>();
    const notes: string[] = [];
    for (const payment of this.payments()) {
      if (!isManualSalesOrderPayment(payment)) {
        continue;
      }
      const note = payment.notes?.trim();
      if (!note || seen.has(note)) {
        continue;
      }
      seen.add(note);
      notes.push(note);
    }
    return notes;
  }

  paymentCardLines(): SalesOrderPaymentDisplayLine[] {
    const lines = this.paymentDisplayLines();
    const header = this.normalizePaymentLabel(this.paymentMethodHeaderLabel());
    if (lines.length === 1) {
      const only = lines[0];
      const label = this.normalizePaymentLabel(only.label || this.paymentMethodLabel(only.method));
      if (label === header) {
        return [];
      }
    }
    return lines;
  }

  paymentDisplayLines(): SalesOrderPaymentDisplayLine[] {
    const lines = this.order()?.payment_display?.lines;
    return Array.isArray(lines) ? lines : [];
  }

  private normalizePaymentLabel(value: string): string {
    return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  }

  formatPaymentDisplayLine(line: SalesOrderPaymentDisplayLine): string {
    const mxn = this.parseNumber(line.amount_mxn);
    const usd = this.parseNumber(line.amount_usd);
    const parts: string[] = [];
    if (mxn > 0) {
      parts.push(this.formatPaymentCurrency(mxn));
    }
    if (usd > 0) {
      parts.push(this.posCollectionUsd(usd));
    }
    return parts.join(' · ') || this.formatPaymentCurrency(0);
  }

  paymentSourceLabel(payment: SalesOrderPayment): string {
    return salesOrderPaymentSourceLabel(payment);
  }

  getPaymentStatusClass(): string {
    const status = this.getPaymentStatus().trim().toLowerCase();
    if (status === 'pagado') return 'status-paid';
    if (status === 'parcial') return 'status-partial';
    return 'status-pending';
  }

  /** «Recibido USD 100.00 · Tipo de cambio 19.10», si el pago se convirtió. */
  paymentReceivedText(payment: SalesOrderPayment): string {
    if (payment.received_amount == null || !payment.exchange_rate) return '';
    const amount = this.formatPaymentCurrency(payment.received_amount);
    const received = payment.received_currency === 'USD' ? amount.replace('$', 'USD ') : amount;
    return `Recibido ${received} · Tipo de cambio ${payment.exchange_rate}`;
  }

  formatPaymentCurrency(value: number | string | undefined | null): string {
    const amount = this.parseNumber(value);
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      // Los importes siempre están en pesos; la moneda de la orden es solo la del documento.
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }

  readonly payIcons = { Plus, Paperclip, Upload, Trash2, Wallet };

  /** Ícono por método de pago (pestaña Pagos). */
  paymentMethodIcon(method?: string | null): any {
    switch ((method || '').toLowerCase()) {
      case 'cash': return Banknote;
      case 'card': return CreditCard;
      case 'transfer': return Landmark;
      case 'check': return ScrollText;
      case 'mixed': return Shuffle;
      default: return Wallet;
    }
  }

  paymentMethodLabel(method?: string | null): string {
    return salesOrderPaymentMethodLabel(method);
  }

  canDeletePayment(payment: SalesOrderPayment): boolean {
    return isManualSalesOrderPayment(payment);
  }

  paymentDocuments(payment: SalesOrderPayment): SalesOrderPaymentDocument[] {
    return Array.isArray(payment.documents) ? payment.documents : [];
  }

  registerPayment(): void {
    const order = this.order();
    if (!order || !this.canAddPayment() || this.registeringPayment()) return;

    const dialogRef = this.dialog.open(SalesOrderPaymentDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      panelClass: 'payment-dialog-panel',
      data: {
        remainingAmount: this.getRemainingAmount(),
        totalAmount: this.getOrderTotalForPayments(),
        amountPaid: this.getPaidAmount(),
        // Los importes de la orden siempre están en pesos.
        currency: 'MXN',
        quoteOrderId: this.authService.hasFeature(SUBMODULES.posCreditPayments) ? order.id : undefined,
      },
      disableClose: false,
    });

    dialogRef.afterClosed().subscribe((result: SalesOrderPaymentDialogResult | null) => {
      if (!result?.payload) return;
      this.registeringPayment.set(true);
      this.salesOrderService
        .registerPayment(order.id, result.payload, result.file)
        .subscribe({
          next: () => {
            this.registeringPayment.set(false);
            this.toast.success('Pago registrado exitosamente');
            this.loadOrder(true);
          },
          error: (error) => {
            this.registeringPayment.set(false);
            this.toast.error(error?.message || 'Error al registrar pago');
          },
        });
    });
  }

  deletePayment(payment: SalesOrderPayment): void {
    const order = this.order();
    if (!order || !this.canDeletePayment(payment) || this.deletingPaymentId()) return;

    const confirmed = window.confirm('¿Eliminar este pago manual? Se recalculará el saldo pendiente.');
    if (!confirmed) return;

    this.deletingPaymentId.set(payment.id);
    this.salesOrderService.deletePayment(order.id, payment.id).subscribe({
      next: () => {
        this.deletingPaymentId.set(null);
        this.toast.success('Pago eliminado');
        this.loadOrder(true);
      },
      error: (error) => {
        this.deletingPaymentId.set(null);
        this.toast.error(error?.message || 'No se pudo eliminar el pago');
      },
    });
  }

  openPaymentDocument(doc: SalesOrderPaymentDocument): void {
    if (!doc.url) {
      this.toast.info('El comprobante no tiene URL disponible');
      return;
    }
    if (this.canPreviewFile(doc.file_name)) {
      openInvoicePdfViewer(this.dialog, doc.url, doc.file_name || 'Comprobante');
      return;
    }
    window.open(doc.url, '_blank', 'noopener,noreferrer');
  }

  onPaymentDocumentSelected(payment: SalesOrderPayment, event: Event): void {
    const order = this.order();
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!order || !file || this.uploadingPaymentDocId()) return;

    if (file.size > 10 * 1024 * 1024) {
      this.toast.error('El archivo no puede superar 10 MB');
      return;
    }

    this.uploadingPaymentDocId.set(payment.id);
    this.salesOrderService.uploadPaymentDocument(order.id, payment.id, file).subscribe({
      next: () => {
        this.uploadingPaymentDocId.set(null);
        this.toast.success('Comprobante subido');
        this.loadOrder(true);
      },
      error: (error) => {
        this.uploadingPaymentDocId.set(null);
        this.toast.error(error?.message || 'No se pudo subir el comprobante');
      },
    });
  }

  getCustomerDisplayName(): string {
    return formatTitleCase(resolveSalesOrderCustomerName(this.order()));
  }

  getSucursalDisplayName(): string {
    const order = this.order();
    const value = order?.sucursal ?? order?.billing_branch?.code;
    if (!value?.trim()) {
      return '—';
    }
    return formatTitleCase(value.trim());
  }

  getSucursalSubtitle(): string {
    const branch = this.order()?.billing_branch;
    if (!branch) {
      return '';
    }
    return [branch.city, branch.state].filter(Boolean).join(', ');
  }

  getRazonSocialDisplayName(): string {
    const order = this.order();
    const value = order?.razon_social ?? order?.fiscal_configuration?.razon_social ?? order?.fiscal_razon_social;
    if (!value?.trim()) {
      return '—';
    }
    return formatTitleCase(value.trim());
  }

  getRazonSocialSubtitle(): string {
    const fiscal = this.order()?.fiscal_configuration;
    const rfc = fiscal?.rfc?.trim() || '';
    const prefix = fiscal?.prefix?.trim();
    if (rfc && prefix) return `${rfc} · ${prefix}`;
    return rfc || prefix || '';
  }

  getPublicInvoiceCode(): string | null {
    const code = this.order()?.public_invoice_code?.trim();
    return code || null;
  }

  getSelfInvoiceUrl(): string | null {
    const url = this.order()?.self_invoice_url?.trim();
    return url || null;
  }

  async copyPublicInvoiceCode(event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    const code = this.getPublicInvoiceCode();
    if (!code) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      this.toast.success('Folio público copiado');
    } catch {
      this.toast.error('No se pudo copiar el folio público');
    }
  }

  /** @deprecated Usar getRazonSocialDisplayName() */
  getFiscalDisplayName(): string {
    return this.getRazonSocialDisplayName();
  }

  posPaymentMethodLabel(): string {
    return posCollectionMethodLabel(this.posCollection()?.payment_method);
  }

  posCollectionBreakdown(pay: PosSaleCollection) {
    return buildPosCollectionBreakdown(pay);
  }

  posCollectionUsd(value: unknown): string {
    return posCollectionUsdLabel(value);
  }

  formatPosCollectedAt(value?: string | null): string {
    return formatCompactBusinessDate(value);
  }

  isPosOrder(): boolean {
    return this.order()?.sales_order_type === 'POS';
  }

  formatPosUserLabel(user: Parameters<typeof formatPosUser>[0]): string {
    return formatPosUser(user);
  }

  getLineUom(item: SalesOrderLineItem): string {
    return (
      item.uom_name ||
      item.product_uom?.uom?.name ||
      item.base_uom_name ||
      item.base_uom?.name ||
      'Unidad'
    );
  }

  getLineTotal(item: SalesOrderLineItem): number {
    if (item.line_total != null && item.line_total !== '') {
      return this.parseNumber(item.line_total);
    }
    const taxable = Math.max(
      this.getLineSubtotal(item) - this.parseNumber(item.line_discount_amount),
      0
    );
    return taxable + this.getLineIvaAmount(item) + this.getLineIepsAmount(item);
  }

  getBatchAllocationsRows(): Array<{ item: SalesOrderLineItem; allocation: any }> {
    const rows: Array<{ item: SalesOrderLineItem; allocation: any }> = [];
    for (const item of this.lineItems()) {
      const allocations = Array.isArray(item.batch_allocations) ? item.batch_allocations : [];
      for (const allocation of allocations) {
        rows.push({ item, allocation });
      }
    }
    return rows;
  }

  getAllocationBatchLabel(row: { allocation?: { inventory_batch?: { batch_number?: string }; inventory_batch_id?: string } }): string {
    return (
      row.allocation?.inventory_batch?.batch_number ||
      row.allocation?.inventory_batch_id ||
      '—'
    );
  }

  getAllocationBatchId(row: {
    allocation?: {
      inventory_batch?: { id?: string };
      inventory_batch_id?: string;
      batch_id?: string;
    };
  }): string | null {
    const id =
      row.allocation?.inventory_batch?.id ||
      row.allocation?.inventory_batch_id ||
      row.allocation?.batch_id;
    return id ? String(id) : null;
  }

  canOpenBatch(row: {
    allocation?: {
      inventory_batch?: { id?: string };
      inventory_batch_id?: string;
      batch_id?: string;
    };
  }): boolean {
    return !!this.getAllocationBatchId(row);
  }

  openBatchDetail(
    row: {
      allocation?: {
        inventory_batch?: { id?: string };
        inventory_batch_id?: string;
        batch_id?: string;
      };
    },
    event?: Event
  ): void {
    event?.stopPropagation();
    const batchId = this.getAllocationBatchId(row);
    if (!batchId) return;
    this.dialog.open(BatchDetailDialogComponent, {
      ...BATCH_DETAIL_DIALOG_OPTIONS,
      data: { batchId },
    });
  }

  getInvoices(): SalesOrderInvoice[] {
    const invoices = this.order()?.invoices;
    return Array.isArray(invoices) ? invoices : [];
  }

  private loadInvoiceSummaryIfAllowed(): void {
    if (!this.canViewInvoicingTab()) {
      this.invoiceSummary.set(null);
      this.headerInvoices.set([]);
      this.invoicesCount.set(this.getInvoices().length);
      return;
    }

    this.invoiceService.getInvoices(this.data.orderId).subscribe({
      next: (invoices) => {
        this.headerInvoices.set(invoices);
        this.invoicesCount.set(invoices.length);
        const vigentes = countVigenteInvoices(invoices);
        this.invoiceSummary.set(`Facturas: ${invoices.length} · Vigentes: ${vigentes}`);
      },
      error: () => {
        this.headerInvoices.set([]);
        this.invoicesCount.set(this.getInvoices().length);
        this.invoiceSummary.set(null);
      },
    });

    this.invoiceService.listInvoiceEmails(this.data.orderId).subscribe({
      next: (rows) => this.invoiceEmailsCount.set(rows.length),
      error: () => this.invoiceEmailsCount.set(0),
    });
  }

  getLineItemsCount(): number {
    return this.lineItems().length;
  }

  getPaymentsCount(): number {
    return this.payments().length;
  }

  getDocumentsCount(): number {
    return this.documents().length;
  }

  getBatchesCount(): number {
    return this.getBatchAllocationsRows().length;
  }

  getInvoicesCount(): number {
    return this.invoicesCount();
  }

  getShippingCount(): number {
    return this.shippingInfo()?.has_shipping ? 1 : 0;
  }

  getInvoiceEmailsCount(): number {
    return this.invoiceEmailsCount();
  }

  onInvoicingTabChanged(): void {
    this.loadOrder(true);
  }

  onInvoiceEmailsChanged(count: number): void {
    this.invoiceEmailsCount.set(count);
  }

  canOpenCustomer(): boolean {
    return resolveSalesOrderCustomerId(this.order()) != null;
  }

  canOpenBranch(): boolean {
    const order = this.order();
    const branchId = order?.billing_branch_id ?? order?.billing_branch?.id;
    const fiscalId = order?.fiscal_configuration_id ?? order?.fiscal_configuration?.id;
    return !!(branchId && fiscalId);
  }

  canOpenFiscal(): boolean {
    return !!(this.order()?.fiscal_configuration_id || this.order()?.fiscal_configuration?.id);
  }

  openCustomerInNewTab(): void {
    const customerId = resolveSalesOrderCustomerId(this.order());
    if (customerId == null) return;
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/customers/detail', customerId])
    );
    window.open(url, '_blank');
  }

  openBranchDialog(): void {
    const order = this.order();
    const branchId = order?.billing_branch_id ?? order?.billing_branch?.id;
    const fiscalConfigId = order?.fiscal_configuration_id ?? order?.fiscal_configuration?.id;
    if (!branchId || !fiscalConfigId) return;

    this.dialog.open(BranchModalComponent, {
      data: { fiscalConfigId, branchId },
      width: '80vw',
      maxWidth: '1000px',
    });
  }

  openFiscalDialog(): void {
    const fiscalId = this.order()?.fiscal_configuration?.id ?? this.order()?.fiscal_configuration_id;
    if (!fiscalId) return;

    const openModal = (fiscalConfig: FiscalConfiguration) => {
      this.dialog.open(FiscalConfigurationModalComponent, {
        data: { fiscalConfig },
        width: '80vw',
        maxWidth: '1000px',
      });
    };

    const embedded = this.order()?.fiscal_configuration;
    this.fiscalConfigService.getFiscalConfiguration(fiscalId).subscribe({
      next: (fiscalConfig) => openModal(fiscalConfig),
      error: () => {
        if (embedded) {
          openModal({ ...embedded, id: fiscalId } as FiscalConfiguration);
        }
      },
    });
  }

  openProductDetail(item: SalesOrderLineItem): void {
    const productId = item.product?.id ?? item.product_id;
    if (!productId) return;
    this.dialog.open(ProductDetailModalComponent, {
      ...PRODUCT_DETAIL_DIALOG_CONFIG,
      data: {
        product: {
          id: productId,
          name: item.product?.name,
          sku: item.product?.sku,
        },
        isNew: false,
        iepsEnabled: this.iepsEnabled(),
      },
    });
  }

  canOpenProduct(item: SalesOrderLineItem): boolean {
    return !!(item.product?.id || item.product_id);
  }

  hasDocuments(): boolean {
    return this.documents().length > 0;
  }

  /** Nota de remisión de esta orden, sin guardarla como documento. */
  openRemission(): void {
    const order = this.order();
    if (!order) return;
    this.opening.run(order.id, this.remissions.pdfUrl(order.id)).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, `Remisión ${order.folio}`, `Remision-${order.folio}.pdf`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir la remisión')),
    });
  }

  regeneratePDF(): void {
    this.openRegenerateLanguageModal();
  }

  openRegenerateLanguageModal(): void {
    if (this.regeneratingPDF()) return;
    this.selectedRegenerateLanguage.set(this.getDefaultDocumentLanguage());
    this.keepPreviousDocument.set(false);
    this.showRegenerateLanguageModal.set(true);
  }

  closeRegenerateLanguageModal(): void {
    if (this.regeneratingPDF()) return;
    this.showRegenerateLanguageModal.set(false);
  }

  confirmRegenerateDocument(): void {
    const orderId = this.order()?.id;
    const language = this.selectedRegenerateLanguage();
    const keepPrevious = this.keepPreviousDocument();
    if (!orderId || this.regeneratingPDF()) return;

    this.regeneratingPDF.set(true);
    this.salesOrderService.regenerateOriginalPDF(orderId, language, keepPrevious).subscribe({
      next: (response) => {
        this.regeneratingPDF.set(false);
        this.showRegenerateLanguageModal.set(false);
        this.cdr.detectChanges();
        this.toast.success(response?.message || 'PDF original regenerado exitosamente');
        this.loadOrder();
      },
      error: (error) => {
        this.regeneratingPDF.set(false);
        this.cdr.detectChanges();
        this.toast.error(error?.message || 'Error al regenerar PDF original');
        console.error('Error regenerating original PDF:', error);
      }
    });
  }

  downloadingTicketPdf = signal(false);

  downloadTicketPdf(): void {
    const orderId = this.order()?.id;
    const folio = this.order()?.folio || 'ticket';
    if (!orderId || !this.canTicketReciboActions() || this.downloadingTicketPdf()) {
      return;
    }

    this.downloadingTicketPdf.set(true);
    this.salesOrderService.downloadTicketPdf(orderId).subscribe({
      next: (blob) => {
        this.downloadingTicketPdf.set(false);
        this.cdr.detectChanges();
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), `TICKET-${folio}`, `TICKET-${folio}.pdf`, 'ticket');
        if (!this.hasTicketDocument()) {
          this.loadOrder();
        }
      },
      error: () => {
        this.downloadingTicketPdf.set(false);
        this.cdr.detectChanges();
        this.toast.error('No se pudo generar el PDF del ticket');
      },
    });
  }

  reprintTicketRecibo(): void {
    const orderId = this.order()?.id;
    if (!orderId || !this.canTicketReciboActions() || this.reprintingTicket()) {
      return;
    }

    this.reprintingTicket.set(true);
    this.salesOrderService.reprintTicketRecibo(orderId).subscribe({
      next: (response) => {
        this.reprintingTicket.set(false);
        this.cdr.detectChanges();
        this.toast.success(response?.message || 'Ticket listo para imprimir');
        const folio = this.order()?.folio || orderId;
        void this.printTicketReceipt(response.receipt, folio);
      },
      error: (error) => {
        this.reprintingTicket.set(false);
        this.cdr.detectChanges();
        this.toast.error(error?.message || 'No hay ticket guardado para reimprimir');
        console.error('Error reprinting ticket/recibo:', error);
      },
    });
  }

  regenerateTicketRecibo(): void {
    const orderId = this.order()?.id;
    if (!orderId || !this.canTicketReciboActions() || this.regeneratingTicket()) {
      return;
    }

    this.regeneratingTicket.set(true);
    this.salesOrderService.regenerateTicketRecibo(orderId).subscribe({
      next: (response) => {
        this.regeneratingTicket.set(false);
        void this.handleTicketReciboRegenerate(response, orderId);
      },
      error: (error) => {
        this.regeneratingTicket.set(false);
        this.cdr.detectChanges();
        this.toast.error(error?.message || 'No se pudo regenerar el ticket / recibo');
        console.error('Error regenerating ticket/recibo:', error);
      },
    });
  }

  private async handleTicketReciboRegenerate(
    response: TicketReciboResponse,
    orderId: string
  ): Promise<void> {
    if (Array.isArray(response.documents)) {
      this.documents.set([...response.documents]);
    }
    this.cdr.detectChanges();
    this.toast.success(response?.message || 'TICKET / RECIBO regenerado exitosamente');

    const folio = this.order()?.folio || orderId;
    await this.printTicketReceipt(response.receipt, folio);
    this.loadOrder(true);
  }

  private async printTicketReceipt(receiptRaw: unknown, folio: string): Promise<void> {
    const receipt = normalizePosSaleReceipt(receiptRaw);

    if (!this.receiptPrintService.hasPrintableReceipt(receipt)) {
      this.toast.info('El ticket no incluye datos ESC/POS para imprimir.', { duration: 5000 });
      return;
    }

    this.printingTicket.set(true);
    try {
      // Sin impresora, o si falla al imprimir: se abre el selector de impresoras.
      const printed = await printTicketWithPrinterFallback(this.dialog, this.receiptPrintService, () =>
        this.receiptPrintService.printReceipt(receipt!),
      );
      if (printed) {
        this.toast.success(`Ticket de ${folio} enviado a la impresora`);
      } else {
        this.toast.warning('Configura la impresora térmica antes de imprimir', { duration: 5000 });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'No se pudo imprimir el ticket';
      this.toast.error(message, { duration: 6000 });
    } finally {
      this.printingTicket.set(false);
      this.cdr.detectChanges();
    }
  }

  getDefaultDocumentLanguage(): SalesDocumentLanguage {
    const doc = this.documents().find(d => d.document_type_name === 'DOCUMENTO_ORIGINAL');
    return doc?.document_language === 'en' ? 'en' : 'es';
  }

  getDocumentLanguageLabel(language?: SalesDocumentLanguage | string | null): string | null {
    if (language === 'es') return 'ES';
    if (language === 'en') return 'EN';
    return null;
  }

  getDocumentTypeLabel(documentType: string): string {
    return getSalesOrderDocumentChipLabel(documentType);
  }

  getDocumentBadgeClass(documentType: string): string {
    switch (getSalesOrderDocumentKind(documentType)) {
      case 'original':
        return 'badge-blue';
      case 'delivery':
        return 'badge-green';
      case 'ticket':
        return 'badge-gray';
      default:
        return 'badge-gray';
    }
  }

  formatDocumentDate(dateString?: string | null): string {
    return formatApiDate(dateString, 'month-day');
  }

  previewDocument(doc: SalesOrderDocument): void {
    const url = doc.path?.trim();
    if (!url) return;
    openInvoicePdfViewer(this.dialog, url, doc.document_name || 'Documento');
  }

  downloadDocument(doc: SalesOrderDocument): void {
    const url = doc.path?.trim();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (doc.document_name) link.download = doc.document_name;
    link.click();
  }

  canPreviewDocument(doc: { document_name?: string | null; path?: string | null }): boolean {
    const named = (doc.document_name || '').trim();
    const file = named || (doc.path || '').split('?')[0].split('/').pop() || '';
    return this.canPreviewFile(file);
  }

  private canPreviewFile(name?: string | null): boolean {
    const value = (name || '').trim().toLowerCase();
    if (!value || !value.includes('.')) return true;
    return /\.(pdf|png|jpe?g|webp|gif)$/.test(value);
  }

  isTicketDocument(doc: SalesOrderDocument): boolean {
    return isSalesOrderTicketDocument(doc.document_type_name);
  }

  hasTicketDocument(): boolean {
    return this.documents().some((doc) => this.isTicketDocument(doc));
  }

  openTicketPreview(): void {
    const order = this.order();
    const orderId = order?.id;
    if (!orderId || !this.canTicketReciboActions()) {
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
        title: `Ticket ${order?.folio || orderId}`,
      },
    });
  }
}

/** Fecha local «AAAA-MM-DD» (mínimo del selector de entrega). */
function localIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
