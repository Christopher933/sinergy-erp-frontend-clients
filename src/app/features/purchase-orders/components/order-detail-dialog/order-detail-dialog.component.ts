import { Component, Inject, signal, computed, CUSTOM_ELEMENTS_SCHEMA, ChangeDetectorRef, DestroyRef } from '@angular/core';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiDatePipe } from '../../../../core/pipes/api-date.pipe';
import { formatApiDate } from '../../../../core/utils/api-datetime.util';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { Document, DocumentLanguage, DocumentType, PurchaseOrder } from '../../models/purchase-order.model';
import { purchaseOrderReceivedLots } from '../../models/purchase-order-lot.model';
import { LineItem } from '../../models/line-item.model';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import {
  PurchaseOrderNotesDialogComponent,
  PurchaseOrderNotesDialogResult,
} from '../purchase-order-notes-dialog/purchase-order-notes-dialog.component';
import { ReceiptModalComponent } from '../receipt-modal/receipt-modal.component';
import { PurchaseOrderLotsTabComponent } from '../purchase-order-lots-tab/purchase-order-lots-tab.component';
import { PurchaseOrderRealCostTabComponent } from '../purchase-order-real-cost-tab/purchase-order-real-cost-tab.component';
import { PurchaseOrderMovementsTabComponent } from '../purchase-order-movements-tab/purchase-order-movements-tab.component';
import { PurchaseOrderReceptionsTabComponent } from '../purchase-order-receptions-tab/purchase-order-receptions-tab.component';
import { PaymentDialogComponent, PaymentFormData } from '../payment-dialog/payment-dialog.component';
import { EditPurchaseOrderLineDialogComponent } from '../edit-purchase-order-line-dialog/edit-purchase-order-line-dialog.component';
import { AddPurchaseOrderLineDialogComponent } from '../add-purchase-order-line-dialog/add-purchase-order-line-dialog.component';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { BatchDetailDialogComponent } from '../../../inventory/components/batch-detail-dialog/batch-detail-dialog.component';
import { BATCH_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/batch-detail-dialog.config';
import { FiscalConfigurationModalComponent } from '../../../settings/components/fiscal-configuration-modal/fiscal-configuration-modal.component';
import { BranchModalComponent } from '../../../settings/components/branch-modal/branch-modal.component';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { isFiscalFlagOn } from '../../../settings/utils/fiscal-tax-flags.util';
import { VendorDetailModalComponent, VENDOR_FORM_DIALOG_CONFIG } from '../../../settings/components/vendor-detail-modal/vendor-detail-modal.component';
import { VendorService } from '../../../settings/services/vendor.service';
import { Vendor } from '../../../settings/models/vendor.model';
import { WarehouseDetailModalComponent } from '../../../settings/components/warehouse-detail-modal/warehouse-detail-modal.component';
import { WarehouseService } from '../../../settings/services/warehouse.service';
import { Warehouse } from '../../../settings/models/warehouse.model';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG, WAREHOUSE_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { PURCHASE_ORDER_PERMISSIONS } from '../../config/permissions.config';
import { ReceiptCorrectionDialogComponent } from '../receipt-correction-dialog/receipt-correction-dialog.component';
import { formatTitleCase } from '../../../sales-orders/utils/sales-order-display.util';
import {
  formatPedimentoDisplay,
  formatPurchaseOrderUnitCost,
  formatVendorInvoiceDisplay,
  isInternationalPurchaseOrder,
  resolveVendorInvoiceNumbers,
  parsePurchaseOrderDecimal,
} from '../../utils/purchase-order-display.util';
import { RealCostPreview } from '../../utils/purchase-order-real-cost-preview.util';
import { canViewInventoryMargin } from '../../../inventory/utils/inventory-margin-access.util';
import { canViewPurchaseOrderRealCost } from '../../utils/purchase-order-real-cost-access.util';
import { CreatePurchaseOrderModalComponent } from '../create-purchase-order-modal/create-purchase-order-modal.component';
import { orderCloneDialogConfig } from '../../../../core/utils/order-clone.util';
import {
  PurchaseOrderPedimentoDialogComponent,
  PurchaseOrderPedimentoDialogResult,
} from '../purchase-order-pedimento-dialog/purchase-order-pedimento-dialog.component';
import {
  PurchaseOrderVendorInvoiceDialogComponent,
  PurchaseOrderVendorInvoiceDialogResult,
} from '../purchase-order-vendor-invoice-dialog/purchase-order-vendor-invoice-dialog.component';
import {
  PO_COMPACT_QUERY,
  matchesPurchaseOrderQuery,
  purchaseOrderDialogConfig,
} from '../../utils/purchase-order-dialog-config.util';

/** Pestaña "Resumen" (solo táctil): muestra la información lateral como una pestaña más. */
const SUMMARY_TAB_INDEX = 99;

@Component({
  selector: 'app-order-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    NgTemplateOutlet,
    FormsModule,
    MatDialogModule,
    RemoveTrailingZerosPipe,
    ApiDatePipe,
    SpinnerComponent,
    PurchaseOrderLotsTabComponent,
    PurchaseOrderRealCostTabComponent,
    PurchaseOrderMovementsTabComponent,
    PurchaseOrderReceptionsTabComponent,
  ],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './order-detail-dialog.component.html',
  styleUrls: ['./order-detail-dialog.component.scss'],
  host: {
    'class': 'order-detail-dialog-container'
  }
})
export class OrderDetailDialogComponent {
  order = signal<PurchaseOrder | null>(null);
  loading = signal<boolean>(true);
  refreshing = signal(false);
  readonly summaryTabIndex = SUMMARY_TAB_INDEX;
  /** < 1024px: una columna, encabezado compacto y "Resumen" como primera pestaña. */
  isCompact = signal<boolean>(matchesPurchaseOrderQuery(PO_COMPACT_QUERY));
  activeTabIndex = signal<number>(this.isCompact() ? SUMMARY_TAB_INDEX : 0);
  liveRealCostPreview = signal<RealCostPreview | null>(null);
  showReceivedTotals = signal<boolean>(false);
  regeneratingPDF = signal<boolean>(false);
  regeneratingReceipt = signal<boolean>(false);
  uploadingDocument = signal<boolean>(false);
  documentTypes = signal<DocumentType[]>([]);
  selectedDocumentTypeId = signal<number | null>(null);
  showUploadDocumentModal = signal<boolean>(false);
  showRegenerateLanguageModal = signal<boolean>(false);
  regenerateTarget = signal<'original' | 'recepcion' | null>(null);
  selectedRegenerateLanguage = signal<DocumentLanguage>('es');
  keepPreviousDocument = signal(false);
  selectedUploadFile: File | null = null;
  selectedUploadFileName = '';
  uploadDocumentNotes = '';

  canReceive = computed(() => {
    const order = this.order();
    return (order?.general_status ?? order?.status) === 'Creada';
  });

  canCancel = computed(() => {
    const order = this.order();
    const status = order?.general_status ?? order?.status;
    return status === 'Creada' || status === 'Recibida';
  });

  canReopen = computed(() => {
    const order = this.order();
    return (order?.general_status ?? order?.status) === 'Cancelada';
  });

  additionalReceiptOpen = computed(() =>
    isFiscalFlagOn(this.order()?.additional_receipt_open, false),
  );

  canReopenForReceipt = computed(() => {
    const order = this.order();
    return (order?.general_status ?? order?.status) === 'Recibida' && !this.additionalReceiptOpen();
  });

  ivaEnabled = computed(() =>
    isFiscalFlagOn(this.order()?.fiscal_configuration?.iva_enabled, true),
  );

  iepsEnabled = computed(() =>
    isFiscalFlagOn(this.order()?.fiscal_configuration?.ieps_enabled, true),
  );

  canCorrectReceipt = computed(() => {
    const order = this.order();
    return (order?.general_status ?? order?.status) === 'Recibida'
      && this.authService.hasPermission(PURCHASE_ORDER_PERMISSIONS.correctReceipt);
  });

  /** COM-01: clonar requiere permiso de crear OC. */
  canCloneOrder = computed(
    () =>
      !!this.order() &&
      (this.authService.hasAdminRole() || this.authService.hasPermission(PURCHASE_ORDER_PERMISSIONS.create)),
  );

  /** COM-01: abre el alta prellenada con esta OC; todo editable y nada se guarda hasta confirmar. */
  openCloneOrder(): void {
    const order = this.order();
    if (!order) return;
    this.dialog
      .open(
        CreatePurchaseOrderModalComponent,
        orderCloneDialogConfig({ kind: 'purchase-order', id: order.id, folio: order.folio }),
      )
      .afterClosed()
      .subscribe((created?: { id?: string }) => {
        if (!created?.id) return;
        // Muestra la OC nueva en este mismo diálogo.
        this.data.orderId = created.id;
        this.loadOrder();
      });
  }

  canViewRealCost = computed(() =>
    canViewInventoryMargin(this.authService) && canViewPurchaseOrderRealCost(this.authService),
  );

  get canViewCost(): boolean {
    return canViewInventoryMargin(this.authService);
  }

  canAddPayment = computed(() => {
    const order = this.order();
    if (!order) return false;
    const status = order.general_status ?? order.status;
    if (status === 'Cancelada') return false;
    return this.getRemainingAmount() >= 0.01;
  });

  /** Editar encabezado (cantidades en formulario). */
  canEditOrder = computed(() => {
    const o = this.order();
    if (!o) return false;
    const st = o.general_status ?? o.status;
    return st === 'Creada' || st === 'En Proceso';
  });

  /** Acciones de línea: lápiz, basura y agregar producto. */
  canEditLines = computed(() => {
    const order = this.order();
    if (!order) return false;
    if (typeof order.can_edit_lines === 'boolean') {
      return order.can_edit_lines;
    }
    return (order.general_status ?? order.status) === 'Creada';
  });

  canEditNotes = computed(() => {
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    return status !== 'Cancelada';
  });

  isInternationalVendor = computed(() => isInternationalPurchaseOrder(this.order()));

  canEditPedimento = computed(() => {
    if (!this.isInternationalVendor()) {
      return false;
    }
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    return status === 'Creada' || status === 'Recibida';
  });

  canEditVendorInvoice = computed(() => {
    const status = this.order()?.general_status ?? this.order()?.status ?? '';
    return status === 'Creada' || status === 'Recibida';
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: { orderId: string },
    private dialogRef: MatDialogRef<OrderDetailDialogComponent>,
    private router: Router,
    private purchaseOrderService: PurchaseOrderService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    private dialog: MatDialog,
    private fiscalConfigService: FiscalConfigurationService,
    private vendorService: VendorService,
    private warehouseService: WarehouseService,
    private authService: AuthService,
    private destroyRef: DestroyRef,
  ) {
    this.watchCompactLayout();
    this.loadDocumentTypes();
    this.loadOrder();
  }

  /** Sigue el ancho de pantalla: al pasar a escritorio "Resumen" deja de existir como pestaña. */
  private watchCompactLayout(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(PO_COMPACT_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      this.isCompact.set(event.matches);
      if (!event.matches && this.activeTabIndex() === SUMMARY_TAB_INDEX) {
        this.activeTabIndex.set(0);
      }
    };
    media.addEventListener('change', onChange);
    this.destroyRef.onDestroy(() => media.removeEventListener('change', onChange));
  }

  isSummaryTab(): boolean {
    return this.isCompact() && this.activeTabIndex() === SUMMARY_TAB_INDEX;
  }

  /** Fecha corta `Ago 3 26` (mes corto, día, año a 2 dígitos). */
  formatCompactDate(value?: string | null): string {
    const formatted = formatApiDate(value, 'human');
    return formatted.replace(/(\d{2})(\d{2})$/, '$2');
  }

  loadOrder(silent = false): void {
    if (!silent) {
      this.loading.set(true);
    } else {
      this.refreshing.set(true);
    }
    this.purchaseOrderService.getOrderById(this.data.orderId).subscribe({
      next: (order) => {
        this.order.set(order);
        const status = order.general_status ?? order.status;
        if (status === 'Recibida') {
          this.showReceivedTotals.set(true);
        }
        this.loadDocuments(order.id);
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (error) => {
        console.error('Error loading order:', error);
        this.loading.set(false);
        this.refreshing.set(false);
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

  goToEditForm(): void {
    const id = this.order()?.id;
    if (!id) return;
    this.dialogRef.close(true);
    void this.router.navigate(['/purchase-orders', id, 'edit']);
  }

  openEditLineItem(item: LineItem): void {
    const order = this.order();
    if (!order || !this.canEditLines() || !this.canMutateLine(item)) return;

    this.dialog
      .open(EditPurchaseOrderLineDialogComponent, purchaseOrderDialogConfig({
        width: '460px',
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
      }))
      .afterClosed()
      .subscribe((updated: PurchaseOrder | undefined) => {
        if (!updated) return;
        this.applyLineMutation(updated);
        this.toast.success('Línea actualizada');
      });
  }

  confirmDeleteLineItem(item: LineItem): void {
    const order = this.order();
    if (!order || !this.canEditLines() || !this.canMutateLine(item)) return;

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
        this.purchaseOrderService.deleteLineItem(order.id, item.id).subscribe({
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
    if (!order.vendor_id) {
      this.toast.error('La orden no tiene proveedor');
      return;
    }

    this.dialog
      .open(AddPurchaseOrderLineDialogComponent, purchaseOrderDialogConfig({
        width: '760px',
        maxWidth: '95vw',
        panelClass: 'po-line-dialog-panel',
        autoFocus: 'first-tabbable',
        data: {
          orderId: order.id,
          vendorId: order.vendor_id,
          currency: this.getPaymentCurrency(),
          folio: order.folio,
          ivaEnabled: this.ivaEnabled(),
          iepsEnabled: this.iepsEnabled(),
        },
      }))
      .afterClosed()
      .subscribe((updated: PurchaseOrder | undefined) => {
        if (!updated) return;
        this.applyLineMutation(updated);
        this.toast.success('Producto agregado');
      });
  }

  /** Pinta líneas y totales con la respuesta de PATCH/DELETE/POST (sin GET extra). */
  private applyLineMutation(updated: PurchaseOrder): void {
    const current = this.order();
    if (!updated?.id || !Array.isArray(updated.line_items)) {
      this.loadOrder(true);
      return;
    }

    this.order.set({
      ...current,
      ...updated,
      documents: updated.documents ?? current?.documents,
      payments: updated.payments ?? current?.payments ?? [],
      batches: updated.batches ?? current?.batches,
      batches_summary: updated.batches_summary ?? current?.batches_summary,
      movements: updated.movements ?? current?.movements,
      movements_count: updated.movements_count ?? current?.movements_count,
    });
  }

  openNotesEditor(): void {
    const order = this.order();
    if (!order || !this.canEditNotes()) {
      return;
    }

    this.dialog
      .open(PurchaseOrderNotesDialogComponent, purchaseOrderDialogConfig({
        width: '440px',
        maxWidth: '95vw',
        autoFocus: 'textarea',
        data: {
          orderId: order.id,
          notes: order.notes ?? '',
          folio: order.folio,
        },
      }))
      .afterClosed()
      .subscribe((result: PurchaseOrderNotesDialogResult | undefined) => {
        if (!result?.saved) {
          return;
        }

        this.order.update((current) =>
          current ? { ...current, notes: result.notes ?? undefined } : current
        );
        this.loadDocuments(order.id);
        this.toast.success(result.notes ? 'Notas actualizadas' : 'Notas eliminadas');
      });
  }

  formatPedimento(value?: string | null): string {
    return formatPedimentoDisplay(value);
  }

  openPedimentoEditor(): void {
    const order = this.order();
    if (!order || !this.canEditPedimento()) {
      return;
    }

    this.dialog
      .open(PurchaseOrderPedimentoDialogComponent, purchaseOrderDialogConfig({
        width: '440px',
        maxWidth: '95vw',
        autoFocus: 'input',
        data: {
          orderId: order.id,
          pedimentoNumber: order.pedimento_number ?? '',
          folio: order.folio,
        },
      }))
      .afterClosed()
      .subscribe((result: PurchaseOrderPedimentoDialogResult | undefined) => {
        if (!result?.saved) {
          return;
        }

        this.order.update((current) =>
          current ? { ...current, pedimento_number: result.pedimento_number } : current
        );
        this.toast.success(result.pedimento_number ? 'Pedimento actualizado' : 'Pedimento eliminado');
      });
  }

  formatVendorInvoice(value?: string | null): string {
    return formatVendorInvoiceDisplay(value);
  }

  vendorInvoiceNumbers(): string[] {
    return resolveVendorInvoiceNumbers(this.order());
  }

  openVendorInvoiceEditor(): void {
    const order = this.order();
    if (!order || !this.canEditVendorInvoice()) {
      return;
    }

    this.dialog
      .open(PurchaseOrderVendorInvoiceDialogComponent, purchaseOrderDialogConfig({
        width: '480px',
        maxWidth: '95vw',
        autoFocus: 'input',
        data: {
          orderId: order.id,
          vendorInvoiceNumbers: order.vendor_invoice_numbers,
          vendorInvoiceNumber: order.vendor_invoice_number ?? '',
          folio: order.folio,
        },
      }))
      .afterClosed()
      .subscribe((result: PurchaseOrderVendorInvoiceDialogResult | undefined) => {
        if (!result?.saved) {
          return;
        }

        this.order.update((current) =>
          current
            ? {
                ...current,
                vendor_invoice_number: result.vendor_invoice_number,
                vendor_invoice_numbers: result.vendor_invoice_numbers,
              }
            : current
        );
        this.loadDocuments(order.id);
        this.toast.success(
          result.vendor_invoice_numbers.length
            ? result.vendor_invoice_numbers.length > 1
              ? 'Facturas de proveedor actualizadas'
              : 'Factura de proveedor actualizada'
            : 'Facturas de proveedor eliminadas'
        );
      });
  }

  toggleTotals(showReceived: boolean): void {
    this.showReceivedTotals.set(showReceived);
  }

  getSubtotal(): string {
    return this.formatAmount(this.displayedSubtotalAmount());
  }

  getIVA(): string {
    return this.formatAmount(this.displayedIvaAmount());
  }

  getIEPS(): string {
    return this.formatAmount(this.displayedIepsAmount());
  }

  getTotal(): string {
    return this.formatAmount(this.displayedTotalAmount());
  }

  displayedSubtotalAmount(): number {
    const order = this.order();
    if (!order) return 0;
    return this.parseNumber(this.showReceivedTotals() ? order.received_subtotal : order.requested_subtotal);
  }

  displayedIvaAmount(): number {
    const order = this.order();
    if (!order) return 0;
    return this.parseNumber(this.showReceivedTotals() ? order.received_iva_total : order.requested_iva_total);
  }

  displayedIepsAmount(): number {
    const order = this.order();
    if (!order) return 0;
    return this.parseNumber(this.showReceivedTotals() ? order.received_ieps_total : order.requested_ieps_total);
  }

  displayedTotalAmount(): number {
    const order = this.order();
    if (!order) return 0;
    return this.parseNumber(this.showReceivedTotals() ? order.received_total : order.requested_total);
  }

  displayedContractedAmount(): number {
    return this.parseNumber(this.landedAmountInPaymentCurrency('contracted'));
  }

  displayedInvoiceAmount(): number {
    return this.parseNumber(this.landedAmountInPaymentCurrency('invoice'));
  }

  displayedOperatingAmount(): number {
    return this.parseNumber(this.landedAmountInPaymentCurrency('operating'));
  }

  displayedIgiAmount(): number {
    return this.parseNumber(this.landedAmountInPaymentCurrency('igi'));
  }

  displayedLandedTotalAmount(): number {
    return this.parseNumber(this.landedAmountInPaymentCurrency('total'));
  }

  hasOperatingCosts(): boolean {
    const operating = this.landedAmountInPaymentCurrency('operating');
    return operating != null && operating > 0;
  }

  hasLandedExpenseTotals(): boolean {
    if (!this.canViewRealCost()) {
      return false;
    }
    const extras = this.landedAmountInPaymentCurrency('extras');
    return extras != null && extras > 0;
  }

  hasDisplayedIva(): boolean {
    return this.ivaEnabled() && this.displayedIvaAmount() > 0;
  }

  hasDisplayedIeps(): boolean {
    return this.iepsEnabled() && this.displayedIepsAmount() > 0;
  }

  canMutateLine(item: LineItem): boolean {
    return Number(item.received_original_quantity || 0) <= 0;
  }

  /** Columna IVA si alguna línea tiene IVA (solicitado o recibido). */
  hasLineIvaColumn(): boolean {
    if (!this.ivaEnabled()) return false;
    return (this.order()?.line_items ?? []).some(
      (item) =>
        this.parseNumber(item.iva_percentage) > 0 ||
        this.parseNumber(item.line_iva) > 0 ||
        this.parseNumber(item.received_original_iva_percentage) > 0 ||
        this.parseNumber(item.received_original_iva_unit) > 0
    );
  }

  hasLineIepsColumn(): boolean {
    if (!this.iepsEnabled()) return false;
    return (this.order()?.line_items ?? []).some(
      (item) =>
        this.parseNumber(item.ieps_percentage) > 0 ||
        this.parseNumber(item.line_ieps) > 0 ||
        this.parseNumber(item.received_original_ieps_percentage) > 0 ||
        this.parseNumber(item.received_original_ieps_unit) > 0
    );
  }

  hasLineTax(item: LineItem): boolean {
    return this.getLineIvaAmount(item) > 0 || this.getLineIepsAmount(item) > 0;
  }

  /** Costo unitario sin IVA. En Recibidos usa el costo de recepción si viene. */
  getLineUnitCost(item: LineItem): number {
    if (this.showReceivedTotals()) {
      const received = parsePurchaseOrderDecimal(item.received_original_unit_total);
      if (received > 0) return received;
    }
    return parsePurchaseOrderDecimal(item.unit_total);
  }

  getLineDisplayQuantity(item: LineItem): number {
    if (this.showReceivedTotals()) {
      return this.parseNumber(item.received_original_quantity);
    }
    return this.parseNumber(item.quantity);
  }

  /** Importe de línea sin IVA. */
  getLineSubtotal(item: LineItem): number {
    if (this.showReceivedTotals()) {
      const qty = this.getLineDisplayQuantity(item);
      if (qty <= 0) return 0;
      return this.parseNumber(this.getLineUnitCost(item) * qty);
    }
    return this.parseNumber(item.line_subtotal);
  }

  getLineIvaPercent(item: LineItem): number {
    if (this.showReceivedTotals() && item.received_original_iva_percentage != null) {
      return this.parseNumber(item.received_original_iva_percentage);
    }
    return this.parseNumber(item.iva_percentage);
  }

  /** IVA de la línea en dinero. */
  getLineIvaAmount(item: LineItem): number {
    if (this.showReceivedTotals()) {
      const qty = this.getLineDisplayQuantity(item);
      if (qty <= 0) return 0;
      const unit = this.parseNumber(item.received_original_iva_unit ?? item.iva_unit);
      if (unit > 0) return this.parseNumber(unit * qty);
      const pct = this.getLineIvaPercent(item);
      if (pct <= 0) return 0;
      return this.parseNumber((this.getLineSubtotal(item) * pct) / 100);
    }
    return this.parseNumber(item.line_iva);
  }

  getLineIepsPercent(item: LineItem): number {
    if (this.showReceivedTotals() && item.received_original_ieps_percentage != null) {
      return this.parseNumber(item.received_original_ieps_percentage);
    }
    return this.parseNumber(item.ieps_percentage);
  }

  getLineIepsAmount(item: LineItem): number {
    if (this.showReceivedTotals()) {
      const qty = this.getLineDisplayQuantity(item);
      if (qty <= 0) return 0;
      const unit = this.parseNumber(item.received_original_ieps_unit ?? item.ieps_unit);
      if (unit > 0) return this.parseNumber(unit * qty);
      const pct = this.getLineIepsPercent(item);
      if (pct <= 0) return 0;
      return this.parseNumber((this.getLineSubtotal(item) * pct) / 100);
    }
    return this.parseNumber(item.line_ieps);
  }

  /** Importe de línea con IVA + IEPS. */
  getLineTotal(item: LineItem): number {
    if (this.showReceivedTotals()) {
      return this.parseNumber(
        this.getLineSubtotal(item) + this.getLineIvaAmount(item) + this.getLineIepsAmount(item)
      );
    }
    const persisted = this.parseNumber(item.line_total);
    if (persisted > 0) return persisted;
    return this.parseNumber(
      this.getLineSubtotal(item) + this.getLineIvaAmount(item) + this.getLineIepsAmount(item)
    );
  }

  hasReceivedQuantity(item: LineItem): boolean {
    return this.parseNumber(item.received_original_quantity) > 0;
  }

  getProductsColspan(): number {
    let count = this.canViewCost ? 5 : 4;
    if (this.hasLineIvaColumn()) count += 1;
    if (this.hasLineIepsColumn()) count += 1;
    if (this.canEditLines()) count += 1;
    return count;
  }

  formatAmount(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(this.parseNumber(value));
  }

  formatUnitCost(value: number | string | null | undefined): string {
    return formatPurchaseOrderUnitCost(value);
  }

  getTotalColor(): string {
    return this.showReceivedTotals() ? 'text-green-600' : 'text-blue-600';
  }

  formatCurrency(value: number | string): string {
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    if (isNaN(numValue)) return this.formatAmount(0);
    return this.formatAmount(numValue);
  }

  formatLongDate(value?: string | null): string {
    return formatApiDate(value, 'long');
  }

  formatShortDate(value?: string | null): string {
    return formatApiDate(value, 'month-day');
  }

  getOrderTotalForPayments(): number {
    const order = this.order();
    if (!order) return 0;
    const summary = order.payments_summary;
    if (summary) {
      const paid = this.parseNumber(summary.amount_paid);
      const pending = this.parseNumber(summary.amount_pending);
      return Math.max(paid + pending, 0);
    }
    return this.parseNumber(
      order.requested_total ??
      order.grand_total ??
      order.total_subtotal ??
      0
    );
  }

  getPaidAmount(): number {
    const order = this.order();
    if (order?.payments_summary) {
      return this.parseNumber(order.payments_summary.amount_paid);
    }
    if (!order?.payments?.length) return 0;
    return order.payments.reduce((sum, p) => sum + this.parseNumber(p.amount), 0);
  }

  getRemainingAmount(): number {
    const order = this.order();
    if (!order) return 0;
    if (order.payments_summary) {
      return Math.max(this.parseNumber(order.payments_summary.amount_pending), 0);
    }
    const backendRemaining = this.parseNumber(order.remaining_amount ?? 0);
    if (backendRemaining > 0) {
      return backendRemaining;
    }
    return Math.max(this.getOrderTotalForPayments() - this.getPaidAmount(), 0);
  }

  getPaidPercent(): number {
    const total = this.getOrderTotalForPayments();
    if (total <= 0) return 0;
    return Math.min((this.getPaidAmount() / total) * 100, 100);
  }

  parseNumber(value: number | string | null | undefined): number {
    if (value === null || value === undefined) return 0;
    const parsed = typeof value === 'string' ? parseFloat(value) : value;
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
  }

  private landedAmountInPaymentCurrency(
    kind: 'contracted' | 'invoice' | 'operating' | 'extras' | 'igi' | 'total',
  ): number | null {
    const currency = this.getPaymentCurrency();
    const preview = this.activeTabIndex() === 3 ? this.liveRealCostPreview() : null;
    if (preview) {
      const live = currency === 'USD'
        ? {
            contracted: preview.contracted_usd,
            invoice: preview.invoice_usd,
            operating: preview.operating_extras_usd,
            extras: preview.extras_usd,
            igi: preview.igi_usd,
            total: preview.total_usd,
          }[kind]
        : {
            contracted: preview.contracted_mxn,
            invoice: preview.invoice_mxn,
            operating: preview.operating_extras_mxn,
            extras: preview.extras_mxn,
            igi: preview.igi_mxn,
            total: preview.total_mxn,
          }[kind];
      return live;
    }
    const order = this.order();
    if (!order) {
      return null;
    }
    if (currency === 'USD') {
      return this.parseNullableNumber(
        {
          contracted: order.landed_contracted_usd,
          invoice: order.landed_invoice_usd,
          operating: order.landed_operating_extras_usd,
          extras: order.landed_extras_usd,
          igi: order.landed_igi_usd,
          total: order.landed_total_usd,
        }[kind],
      );
    }
    return this.parseNullableNumber(
      {
        contracted: order.landed_contracted_mxn,
        invoice: order.landed_invoice_mxn,
        operating: order.landed_operating_extras_mxn,
        extras: order.landed_extras_mxn,
        igi: order.landed_igi_mxn,
        total: order.landed_total_mxn,
      }[kind],
    );
  }

  private parseNullableNumber(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const parsed = typeof value === 'string' ? parseFloat(value) : value;
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
  }

  getPaymentCurrency(): 'MXN' | 'USD' {
    const order = this.order();
    return order?.payments_summary?.currency ?? order?.payment_currency ?? 'MXN';
  }

  getPaymentStatus(): string {
    const order = this.order();
    return order?.payments_summary?.payment_status ?? order?.payment_status ?? 'Pendiente';
  }

  getPaymentStatusClass(): string {
    const status = this.getPaymentStatus().trim().toLowerCase();
    if (status === 'pagado' || status === 'pagada') {
      return 'status-paid';
    }
    if (status === 'parcial') {
      return 'status-partial';
    }
    return 'status-pending';
  }

  formatPaymentCurrency(value: number | string): string {
    const amount = this.parseNumber(value);
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: this.getPaymentCurrency(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(Number.isFinite(amount) ? amount : 0);
  }

  initiateReceipt(): void {
    const order = this.order();
    if (!order) return;

    const dialogRef = this.dialog.open(ReceiptModalComponent, purchaseOrderDialogConfig({
      data: { purchaseOrder: order },
      width: '900px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'receipt-modal-panel',
      disableClose: false
    }));

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.showReceivedTotals.set(true);
        this.activeTabIndex.set(0);
        this.loadOrder();
      }
    });
  }

  cancelOrder(): void {
    const order = this.order();
    if (!order) return;
    const received = (order.general_status ?? order.status) === 'Recibida';
    this.dialog
      .open(AlertDialogComponent, {
        width: '460px',
        data: {
          title: received ? 'Cancelar y sacar inventario' : 'Cancelar orden',
          message: received
            ? 'Se cancela la orden y se da salida a lo que se ingresó. La entrada queda en el historial con su fecha, y la salida queda hoy. Si un lote ya no tiene toda la existencia, primero hay que auditarlo y reponerla.'
            : 'La orden pasará a Cancelada. No se movió inventario.',
          type: 'danger',
          text_accept: 'Cancelar orden',
          text_cancel: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.purchaseOrderService.cancelOrder(order.id, {
          reason: received ? 'Cancelación con salida de inventario' : 'Cancelación',
        }).subscribe({
          next: () => {
            this.toast.success('Orden cancelada');
            this.loadOrder();
          },
          error: (error) => {
            this.dialog.open(AlertDialogComponent, {
              width: '480px',
              data: {
                title: 'No se puede cancelar',
                message: error?.message || 'No se pudo cancelar',
                type: 'error',
                text_cancel: 'Entendido',
              },
            });
          },
        });
      });
  }

  reopenForAdditionalReceipt(): void {
    const order = this.order();
    if (!order) return;
    this.dialog
      .open(AlertDialogComponent, {
        width: '480px',
        data: {
          title: 'Reabrir para agregar productos',
          message:
            'La orden vuelve a Creada para agregar los productos del siguiente ingreso. Los lotes que ya entraron se quedan. Al confirmar el recibo, la orden vuelve a Recibida.',
          type: 'warning',
          text_accept: 'Reabrir',
          text_cancel: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.purchaseOrderService.reopenForAdditionalReceipt(order.id).subscribe({
          next: () => {
            this.toast.success('Orden reabierta para otro ingreso');
            this.loadOrder();
          },
          error: (error) => this.toast.error(error?.message || 'No se pudo reabrir'),
        });
      });
  }

  closeAdditionalReceipt(): void {
    const order = this.order();
    if (!order) return;
    this.purchaseOrderService.closeAdditionalReceipt(order.id).subscribe({
      next: () => {
        this.toast.success('La orden volvió a Recibida');
        this.loadOrder();
      },
      error: (error) => this.toast.error(error?.message || 'No se pudo cerrar el ingreso'),
    });
  }

  reopenOrder(): void {
    const order = this.order();
    if (!order) return;
    this.dialog
      .open(AlertDialogComponent, {
        width: '460px',
        data: {
          title: 'Volver a Creada',
          message: 'La orden vuelve a Creada. Si ya se había recibido, el inventario que salió al cancelar no regresa: hay que recibirla de nuevo.',
          type: 'warning',
          text_accept: 'Reabrir',
          text_cancel: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.purchaseOrderService.reopenOrder(order.id).subscribe({
          next: () => {
            this.toast.success('Orden reabierta');
            this.loadOrder();
          },
          error: (error) => this.toast.error(error?.message || 'No se pudo reabrir'),
        });
      });
  }

  openReceiptCorrection(): void {
    const order = this.order();
    if (!order) return;
    this.dialog
      .open(ReceiptCorrectionDialogComponent, purchaseOrderDialogConfig({
        width: '480px',
        maxWidth: '95vw',
        data: { orderId: order.id, lines: order.line_items ?? [] },
      }))
      .afterClosed()
      .subscribe((saved: boolean) => {
        if (!saved) return;
        this.toast.success('Recibo corregido');
        this.loadOrder();
      });
  }

  registerPayment(): void {
    const order = this.order();
    if (!order) return;
    const remainingAmount = this.getRemainingAmount();
    const dialogRef = this.dialog.open(PaymentDialogComponent, purchaseOrderDialogConfig({
      width: '660px',
      maxWidth: '95vw',
      panelClass: 'payment-dialog-panel',
      data: {
        remainingAmount,
        totalAmount: this.getOrderTotalForPayments(),
        currency: this.getPaymentCurrency()
      },
      disableClose: false
    }));

    dialogRef.afterClosed().subscribe((paymentData: PaymentFormData | null) => {
      if (!paymentData) return;
      this.purchaseOrderService.registerPayment(order.id, paymentData).subscribe({
        next: (result) => {
          const credit = result?.credit_created;
          this.toast.success(
            credit?.amount
              ? `Pago registrado. ${this.formatCurrency(credit.amount)} quedan a favor del proveedor.`
              : 'Pago registrado exitosamente',
          );
          this.loadOrder();
        },
        error: (error) => {
          this.toast.error(error?.message || 'Error al registrar pago');
        }
      });
    });
  }

  regeneratePDF(): void {
    this.openRegenerateLanguageModal('original');
  }

  regenerateReceivingPDF(): void {
    this.openRegenerateLanguageModal('recepcion');
  }

  openRegenerateLanguageModal(target: 'original' | 'recepcion'): void {
    if (this.regeneratingPDF() || this.regeneratingReceipt()) return;
    this.regenerateTarget.set(target);
    this.selectedRegenerateLanguage.set(this.getDefaultDocumentLanguage(target));
    this.keepPreviousDocument.set(false);
    this.showRegenerateLanguageModal.set(true);
  }

  closeRegenerateLanguageModal(): void {
    if (this.regeneratingPDF() || this.regeneratingReceipt()) return;
    this.showRegenerateLanguageModal.set(false);
    this.regenerateTarget.set(null);
  }

  confirmRegenerateDocument(): void {
    const orderId = this.order()?.id;
    const target = this.regenerateTarget();
    const language = this.selectedRegenerateLanguage();
    const keepPrevious = this.keepPreviousDocument();
    if (!orderId || !target || this.isRegeneratingDocument()) return;

    const isOriginal = target === 'original';
    if (isOriginal) {
      this.regeneratingPDF.set(true);
    } else {
      this.regeneratingReceipt.set(true);
    }

    const request$ = isOriginal
      ? this.purchaseOrderService.regenerateOriginalPDF(orderId, language, keepPrevious)
      : this.purchaseOrderService.regenerateReceiptPDF(orderId, language, keepPrevious);

    request$.subscribe({
      next: (response) => {
        if (isOriginal) {
          this.regeneratingPDF.set(false);
        } else {
          this.regeneratingReceipt.set(false);
        }
        this.showRegenerateLanguageModal.set(false);
        this.regenerateTarget.set(null);
        this.cdr.detectChanges();
        this.toast.success(response?.message || (
          isOriginal ? 'PDF original regenerado exitosamente' : 'PDF de recepción regenerado exitosamente'
        ));
        this.loadOrder();
      },
      error: (error) => {
        if (isOriginal) {
          this.regeneratingPDF.set(false);
        } else {
          this.regeneratingReceipt.set(false);
        }
        this.cdr.detectChanges();
        this.toast.error(
          error?.message || (isOriginal ? 'Error al regenerar PDF original' : 'Error al regenerar PDF de recepción')
        );
        console.error('Error regenerating document:', error);
      }
    });
  }

  getDefaultDocumentLanguage(target: 'original' | 'recepcion'): DocumentLanguage {
    const docs = this.order()?.documents ?? [];
    const typeNames = target === 'original'
      ? ['DOCUMENTO_ORIGINAL']
      : ['DOCUMENTO_RECIBO', 'DOCUMENTO_RECEPCION'];
    const doc = docs.find(d => typeNames.includes(d.document_type_name));
    return doc?.document_language === 'en' ? 'en' : 'es';
  }

  getDocumentLanguageLabel(language?: DocumentLanguage | string | null): string | null {
    if (language === 'es') return 'ES';
    if (language === 'en') return 'EN';
    return null;
  }

  isRegeneratingDocument(): boolean {
    return this.regeneratingPDF() || this.regeneratingReceipt();
  }

  openUploadDocumentModal(): void {
    this.selectedUploadFile = null;
    this.selectedUploadFileName = '';
    this.uploadDocumentNotes = '';
    this.showUploadDocumentModal.set(true);
  }

  closeUploadDocumentModal(): void {
    if (this.uploadingDocument()) return;
    this.showUploadDocumentModal.set(false);
  }

  openDocumentPicker(input: HTMLInputElement): void {
    if (this.uploadingDocument()) return;
    input.click();
  }

  onDocumentFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.selectedUploadFile = file;
    this.selectedUploadFileName = file.name;
    input.value = '';
  }

  submitUploadDocument(): void {
    const order = this.order();
    const documentTypeId = this.selectedDocumentTypeId();
    const file = this.selectedUploadFile;
    if (!order || !file) return;

    if (!documentTypeId) {
      this.toast.warning('Selecciona un tipo de documento');
      return;
    }

    this.uploadingDocument.set(true);
    this.purchaseOrderService.uploadOrderDocument(order.id, file, Number(documentTypeId)).subscribe({
      next: () => {
        this.uploadingDocument.set(false);
        this.showUploadDocumentModal.set(false);
        this.selectedUploadFile = null;
        this.selectedUploadFileName = '';
        this.uploadDocumentNotes = '';
        this.toast.success('Documento subido correctamente');
        this.loadDocuments(order.id);
      },
      error: (error) => {
        this.uploadingDocument.set(false);
        this.toast.error(error?.message || 'Error al subir documento');
      }
    });
  }

  getDocumentBadgeClass(documentType: string): string {
    const typeMap: { [key: string]: string } = {
      'DOCUMENTO_ORIGINAL': 'badge-blue',
      'DOCUMENTO_RECIBO': 'badge-green',
      'DOCUMENTO_RECEPCION': 'badge-green'
    };
    return typeMap[documentType] || 'badge-gray';
  }

  formatDocumentDate(dateString: string): string {
    const formatted = formatApiDate(dateString, 'month-day');
    return formatted === '—' ? '-' : formatted;
  }

  canPreviewDocument(doc: { path?: string; document_name?: string }): boolean {
    const named = (doc.document_name || '').trim();
    const file = (named || (doc.path || '').split('?')[0].split('/').pop() || '').toLowerCase();
    return !file || !file.includes('.') || /\.(pdf|png|jpe?g|webp|gif)$/.test(file);
  }

  previewDocument(doc: { path?: string; document_name?: string }): void {
    const url = doc.path?.trim();
    if (!url) return;
    openInvoicePdfViewer(this.dialog, url, doc.document_name || 'Documento');
  }

  downloadDocument(doc: { path?: string; document_name?: string }): void {
    const url = doc.path?.trim();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (doc.document_name) link.download = doc.document_name;
    link.click();
  }

  deleteDocument(doc: Document): void {
    const order = this.order();
    if (!order) return;
    this.purchaseOrderService.deleteOrderDocument(doc.id).subscribe({
      next: () => {
        this.toast.success('Documento eliminado');
        this.loadDocuments(order.id);
      },
      error: (error) => {
        this.toast.error(error?.message || 'No se pudo eliminar el documento');
      }
    });
  }

  hasDocuments(): boolean {
    const order = this.order();
    return order && order.documents && order.documents.length > 0;
  }

  private loadDocuments(orderId: string): void {
    this.purchaseOrderService.getOrderDocuments(orderId).subscribe({
      next: (resp) => {
        const current = this.order();
        if (!current) return;
        this.order.set({
          ...current,
          documents: Array.isArray(resp?.data) ? resp.data : []
        });
      },
      error: (error) => {
        console.error('Error loading documents:', error);
      }
    });
  }

  private loadDocumentTypes(): void {
    this.purchaseOrderService.getOrderDocumentTypes().subscribe({
      next: (resp) => {
        const types = Array.isArray(resp?.data) ? resp.data : [];
        this.documentTypes.set(types);
        if (!this.selectedDocumentTypeId() && types.length > 0) {
          this.selectedDocumentTypeId.set(types[0].id);
        }
      },
      error: (error) => {
        console.error('Error loading document types:', error);
      }
    });
  }

  openBatchDetail(batchId: string): void {
    if (!batchId) return;
    this.dialog.open(BatchDetailDialogComponent, {
      ...BATCH_DETAIL_DIALOG_OPTIONS,
      data: { batchId },
    });
  }

  getLineItemsCount(): number {
    return this.order()?.line_items?.length ?? 0;
  }

  getDocumentsCount(): number {
    return this.order()?.documents?.length ?? 0;
  }

  getBatchesCount(): number {
    const summary = this.order()?.batches_summary;
    if (summary?.received_lots != null) {
      return summary.received_lots;
    }
    return purchaseOrderReceivedLots(this.order()?.batches).length;
  }

  getMigratedLotsCount(): number {
    return this.order()?.batches_summary?.migrated_lots ?? 0;
  }

  getMovementsCount(): number {
    const order = this.order();
    const movements = order?.movements;
    if (Array.isArray(movements) && !this.canViewRealCost()) {
      return movements.filter((item) => item.type !== 'real_cost_updated').length;
    }
    if (order?.movements_count != null) {
      return order.movements_count;
    }
    return movements?.length ?? 0;
  }

  getPaymentsCount(): number {
    return this.order()?.payments?.length ?? 0;
  }

  getExtraCostsCount(): number {
    const order = this.order();
    if (order?.extra_costs_count != null) {
      return order.extra_costs_count;
    }
    return order?.extra_costs?.length ?? 0;
  }

  onRealCostPreview(preview: RealCostPreview): void {
    this.liveRealCostPreview.set(preview);
  }

  onRealCostSaved(updated: PurchaseOrder): void {
    const current = this.order();
    this.order.set({
      ...(current ?? updated),
      ...updated,
      documents: current?.documents ?? updated.documents,
      payments: current?.payments ?? updated.payments ?? [],
      payments_summary: current?.payments_summary ?? updated.payments_summary,
      movements: current?.movements ?? updated.movements,
      movements_count: updated.movements_count ?? current?.movements_count,
    });
    this.loadOrder(true);
  }

  getStatusBadgeClass(): string {
    const status = (this.order()?.general_status ?? this.order()?.status ?? '').toString();
    if (status === 'Recibida') return 'status-badge--success';
    if (status === 'En Proceso') return 'status-badge--warning';
    if (status === 'Creada') return 'status-badge--info';
    if (status === 'Cancelada') return 'status-badge--danger';
    return 'status-badge--neutral';
  }

  getFiscalDisplayName(): string {
    return this.getRazonSocialDisplayName();
  }

  getRazonSocialDisplayName(): string {
    const order = this.order();
    const value = order?.razon_social ?? order?.fiscal_configuration?.razon_social;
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

  getWarehouseDisplayName(): string {
    const name = this.order()?.warehouse?.name;
    if (!name?.trim()) {
      // OC nueva: el almacén va por artículo. Si ya se recibió, se listan los de sus lotes.
      const fromBatches = [
        ...new Set(
          (this.order()?.batches ?? [])
            .map((batch) => (batch.warehouse?.name || batch.warehouse_name || '').trim())
            .filter(Boolean),
        ),
      ];
      return fromBatches.length
        ? fromBatches.map((label) => formatTitleCase(label)).join(', ')
        : 'Se elige al recibir';
    }
    return formatTitleCase(name.trim());
  }

  canOpenBranch(): boolean {
    const order = this.order();
    const branchId = order?.billing_branch_id ?? order?.billing_branch?.id;
    const fiscalId = order?.fiscal_configuration_id ?? order?.fiscal_configuration?.id;
    return !!(branchId && fiscalId);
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

  canOpenProduct(item: LineItem): boolean {
    return !!(item.product?.id || item.product_id);
  }

  openProductDetail(item: LineItem): void {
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

  canOpenVendor(): boolean {
    return !!(this.order()?.vendor_id || this.order()?.vendor?.id);
  }

  canOpenWarehouse(): boolean {
    return !!(this.order()?.warehouse_id || this.order()?.warehouse?.id);
  }

  canOpenFiscal(): boolean {
    return !!(this.order()?.fiscal_configuration_id || this.order()?.fiscal_configuration?.id);
  }

  openVendorDialog(): void {
    const vendorId = this.order()?.vendor?.id ?? this.order()?.vendor_id;
    if (!vendorId) return;

    const openModal = (vendor: Vendor) => {
      this.dialog.open(VendorDetailModalComponent, {
        ...VENDOR_FORM_DIALOG_CONFIG,
        data: { vendor },
      }).afterClosed().subscribe((savedVendor?: Vendor) => {
        if (!savedVendor) {
          return;
        }
        this.loadOrder(true);
      });
    };

    const embedded = this.order()?.vendor;
    this.vendorService.getVendor(String(vendorId)).subscribe({
      next: (vendor) => openModal(vendor),
      error: () => {
        if (embedded) {
          openModal({ ...embedded, id: String(vendorId) } as unknown as Vendor);
        }
      },
    });
  }

  openWarehouseDialog(): void {
    const warehouseId = this.order()?.warehouse?.id ?? this.order()?.warehouse_id;
    if (!warehouseId) return;

    const openModal = (warehouse: Warehouse) => {
      this.dialog.open(WarehouseDetailModalComponent, {
        ...WAREHOUSE_DETAIL_DIALOG_CONFIG,
        data: { warehouse },
      });
    };

    const embedded = this.order()?.warehouse;
    this.warehouseService.getWarehouse(warehouseId).subscribe({
      next: (warehouse) => openModal(warehouse),
      error: () => {
        if (embedded) {
          openModal({ id: warehouseId, name: embedded.name } as Warehouse);
        }
      },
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
}
