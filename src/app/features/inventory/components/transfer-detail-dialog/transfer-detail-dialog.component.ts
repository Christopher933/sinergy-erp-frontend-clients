import { Component, Inject, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { InventoryTransferService } from '../../services/inventory-transfer.service';
import { InventoryTransfer, TransferLine, TransferProductSummary } from '../../models/inventory-transfer.model';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import {
  BUSINESS_TIME_ZONE,
  formatApiDate,
  formatCompactBusinessDate,
  parseApiDateTime,
} from '../../../../core/utils/api-datetime.util';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { BatchDetailDialogComponent } from '../batch-detail-dialog/batch-detail-dialog.component';
import { BATCH_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/batch-detail-dialog.config';
import { TransferLocationPathComponent } from '../transfer-location-path/transfer-location-path.component';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Check, CircleAlert, Download, ArrowRight, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import {
  TransferLocationView,
  fromTransferWarehouse,
  isSameFiscal,
  transferNeedsShipping,
} from '../../utils/transfer-location.util';
import { transferStatusLabel, transferStatusLpTone, transferStatusTone } from '../../utils/transfer-status.util';
import { SHIPPING_PERMISSIONS } from '../../../logistics/config/permissions.config';
import { Shipping } from '../../../logistics/models/shipping.model';
import { Truck, truckBusyLabel, truckSelectLabel } from '../../../logistics/models/truck.model';
import { TruckService } from '../../../logistics/services/truck.service';
import { operatorTruckQuery, userHasAssignedBranches } from '../../../logistics/utils/truck-branch-scope.util';
import { ShippingService } from '../../../logistics/services/shipping.service';
import { TruckFormModalComponent } from '../../../logistics/components/truck-form-modal/truck-form-modal.component';
import { ShippingDetailDialogComponent } from '../../../logistics/components/shipping-detail-dialog/shipping-detail-dialog.component';
import { User } from '../../../rbac-tenant-ui/models';
import { UserDetailModalComponent } from '../../../rbac-tenant-ui/components/user-detail-modal/user-detail-modal.component';
import { TransferReceptionDialogComponent } from '../transfer-reception-dialog/transfer-reception-dialog.component';
import { PERMISSIONS } from '../../../../core/config/permissions.config';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';

/** Paso de la línea de tiempo del detalle. */
interface TimelineStep {
  key: string;
  label: string;
  sub: string;
  state: 'done' | 'current' | 'todo' | 'warn' | 'bad';
}

const RECEIVED_STATUSES = ['received', 'received_with_difference', 'completed'];

@Component({
  selector: 'app-transfer-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RemoveTrailingZerosPipe,
    LucideAngularModule,
    TransferLocationPathComponent,
    SpinnerComponent,
  ],
  templateUrl: './transfer-detail-dialog.component.html',
  styleUrl: './transfer-detail-dialog.component.scss',
})
export class TransferDetailDialogComponent implements OnInit {
  readonly X = X;
  readonly ArrowRight = ArrowRight;
  readonly Download = Download;
  readonly Check = Check;
  readonly CircleAlert = CircleAlert;
  readonly statusLabel = transferStatusLabel;
  readonly statusTone = transferStatusTone;
  readonly truckSelectLabel = truckSelectLabel;
  readonly truckBusyLabel = truckBusyLabel;

  transfer = signal<InventoryTransfer | null>(null);
  loading = signal(true);
  downloadingPdf = signal(false);
  shipMode = signal<'new' | 'existing'>('new');
  trucks = signal<Truck[]>([]);
  includeOtherTrucks = signal(false);
  drivers = signal<User[]>([]);
  openShippings = signal<Shipping[]>([]);
  loadingShipOptions = signal(false);
  savingShipping = signal(false);

  // Formulario de envío (signals: la app no usa zone.js).
  shippingDate = signal(this.today());
  truckId = signal('');
  driverId = signal('');
  /** Transportista contratado: no lleva unidad ni chofer propios. */
  externalCarrier = signal(false);
  carrierName = signal('');
  carrierRfc = signal('');
  notes = signal('');
  existingShippingId = signal('');

  private changed = false;

  sourceLocation = computed<TransferLocationView | null>(() => {
    const t = this.transfer();
    return t ? fromTransferWarehouse(t.source_warehouse) : null;
  });

  destLocation = computed<TransferLocationView | null>(() => {
    const t = this.transfer();
    return t ? fromTransferWarehouse(t.destination_warehouse) : null;
  });

  fiscalRelation = computed(() => {
    const source = this.sourceLocation();
    const dest = this.destLocation();
    if (!source || !dest) return null;
    return isSameFiscal(source, dest);
  });

  needsShipping = computed(() => {
    const source = this.sourceLocation();
    const dest = this.destLocation();
    if (!source || !dest) return true;
    return transferNeedsShipping(source, dest);
  });

  selectedTruck = computed(() => this.trucks().find((truck) => truck.id === this.truckId()) ?? null);
  selectedDriver = computed(() => this.drivers().find((driver) => driver.id === this.driverId()) ?? null);

  productGroups = computed(() => {
    const transfer = this.transfer();
    if (!transfer) return [];

    const products: TransferProductSummary[] = transfer.products?.length
      ? transfer.products
      : [
          {
            product_id: transfer.product_id ?? '',
            product_name: transfer.product_name,
            product_sku: transfer.product_sku,
            uom_id: transfer.uom_id ?? '',
            uom_name: transfer.uom_name,
            quantity: transfer.total_quantity,
            lines_count: transfer.lines?.length ?? 0,
          },
        ];

    return products.map((product) => ({
      ...product,
      lines: (transfer.lines ?? []).filter((line) => this.lineBelongsTo(line, product, products.length)),
    }));
  });

  /** ¿Alguna línea ya trae cantidad recibida? Muestra la columna "Recibido". */
  hasReceivedQuantities = computed(() =>
    (this.transfer()?.lines ?? []).some((line) => line.quantity_received != null && line.quantity_received !== '')
  );

  /**
   * Pasos de la transferencia: Creada → Envío (si cambia de sucursal) → Recibida.
   * Si se canceló, el último paso es "Cancelada".
   */
  timeline = computed<TimelineStep[]>(() => {
    const t = this.transfer();
    if (!t) return [];
    const status = t.status ?? 'pending';
    const shipped = status === 'in_transit' || RECEIVED_STATUSES.includes(status);
    const received = RECEIVED_STATUSES.includes(status);
    const steps: TimelineStep[] = [
      { key: 'created', label: 'Creada', sub: this.formatCompact(t.created_at), state: 'done' },
    ];

    if (status === 'cancelled') {
      steps.push({ key: 'cancelled', label: 'Cancelada', sub: 'Stock devuelto al origen', state: 'bad' });
      return steps;
    }

    if (this.needsShipping()) {
      steps.push({
        key: 'shipping',
        label: shipped ? 'Enviada' : t.shipping_id ? 'Envío asignado' : 'Por enviar',
        sub: t.shipping_date
          ? this.formatCompact(t.shipping_date)
          : t.shipping_id
            ? t.shipping_status || 'Creado'
            : 'Sin envío',
        state: shipped ? 'done' : 'current',
      });
    }

    steps.push({
      key: 'received',
      label: status === 'received_with_difference' ? 'Recibida con diferencia' : 'Recibida',
      sub: received ? this.formatCompact(t.received_at) : status === 'in_transit' || !this.needsShipping() ? 'Por recibir' : '',
      state: received
        ? status === 'received_with_difference'
          ? 'warn'
          : 'done'
        : status === 'in_transit' || !this.needsShipping()
          ? 'current'
          : 'todo',
    });
    return steps;
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: { transferId: string },
    private dialogRef: MatDialogRef<TransferDetailDialogComponent>,
    private transferService: InventoryTransferService,
    private dialog: MatDialog,
    private toast: ToastService,
    private auth: AuthService,
    private truckService: TruckService,
    private shippingService: ShippingService,
  ) {
    // Especificación de modal de Transferencias (radio, sombra, pantalla completa en celular).
    this.dialogRef.addPanelClass('trf-modal-panel');
  }

  ngOnInit(): void {
    this.transferService.getTransferById(this.data.transferId).subscribe({
      next: (transfer) => {
        this.transfer.set(transfer);
        this.loading.set(false);
        if (this.canAssignShipping(transfer)) this.loadShipOptions();
      },
      error: () => this.loading.set(false),
    });
  }

  canCreateShipping(): boolean {
    return this.auth.hasPermission(SHIPPING_PERMISSIONS.create);
  }

  canReadShipping(): boolean {
    return this.auth.hasPermission(SHIPPING_PERMISSIONS.viewDetail);
  }

  canAssignShipping(transfer: InventoryTransfer | null = this.transfer()): boolean {
    return (
      !!transfer &&
      transfer.status === 'pending' &&
      !transfer.shipping_id &&
      this.needsShipping() &&
      this.canCreateShipping()
    );
  }

  canEditTransfer(): boolean {
    return (
      this.auth.hasPermission(PERMISSIONS.inventory.write) ||
      this.auth.hasPermission(PERMISSIONS.inventory.transfer) ||
      this.auth.hasPermission(PERMISSIONS.inventory.create)
    );
  }

  canReceive(transfer: InventoryTransfer | null = this.transfer()): boolean {
    if (!transfer || !this.canEditTransfer()) return false;
    if (transfer.status === 'in_transit') return true;
    return transfer.status === 'pending' && !this.needsShipping();
  }

  canCancel(transfer: InventoryTransfer | null = this.transfer()): boolean {
    return !!transfer && transfer.status === 'pending' && this.canEditTransfer();
  }

  close(): void {
    this.dialogRef.close(this.changed);
  }

  openReception(): void {
    const transfer = this.transfer();
    if (!transfer || !this.canReceive(transfer)) return;
    this.dialog
      .open(TransferReceptionDialogComponent, {
        data: { transfer },
        width: '700px',
        maxWidth: '96vw',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.changed = true;
        this.reloadTransfer();
      });
  }

  cancelTransfer(): void {
    const transfer = this.transfer();
    if (!transfer || !this.canCancel(transfer)) return;
    this.dialog
      .open(ConfirmDialogComponent, {
        width: '440px',
        data: {
          title: 'Cancelar transferencia',
          message: `Se devuelve el stock de ${transfer.folio} al almacén origen.`,
          confirmText: 'Cancelar transferencia',
          cancelText: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (!ok) return;
        this.transferService.cancelTransfer(transfer.id).subscribe({
          next: () => {
            this.toast.success(`${transfer.folio} cancelada`);
            this.changed = true;
            this.reloadTransfer();
          },
          error: (err) => this.toast.error(err?.message || 'No se pudo cancelar'),
        });
      });
  }

  downloadPdf(): void {
    const t = this.transfer();
    if (!t || this.downloadingPdf()) return;

    this.downloadingPdf.set(true);
    this.transferService.downloadTransferPdf(t.id, t.folio).subscribe({
      next: ({ blob, filename }) => {
        this.downloadingPdf.set(false);
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), filename || t.folio || 'Transferencia');
      },
      error: (err) => {
        this.downloadingPdf.set(false);
        this.toast.error(err?.message || 'No se pudo descargar el PDF');
      },
    });
  }

  formatDate(dateString: string): string {
    const date = parseApiDateTime(dateString);
    if (!date) return '—';
    const day = new Intl.DateTimeFormat('es-MX', {
      timeZone: BUSINESS_TIME_ZONE,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    const time = new Intl.DateTimeFormat('es-MX', {
      timeZone: BUSINESS_TIME_ZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
    return `${day}, ${time}`;
  }

  /** Fecha corta "Ago 3 26"; vacío si no hay fecha. */
  formatCompact(value: string | null | undefined): string {
    if (!value) return '';
    const formatted = formatCompactBusinessDate(value);
    return formatted === '—' ? '' : formatted;
  }

  /** Fecha corta + hora: "Ago 3 26 · 4:15 p.m.". */
  formatDateTime(value: string | null | undefined): string {
    const date = parseApiDateTime(value);
    if (!date) return '—';
    const time = new Intl.DateTimeFormat('es-MX', {
      timeZone: BUSINESS_TIME_ZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
    return `${formatCompactBusinessDate(value)} · ${time}`;
  }

  statusLpTone(status: string | null | undefined): string {
    return transferStatusLpTone(status);
  }

  formatShippingDate(dateString: string | null | undefined): string {
    if (!dateString) return '';
    return formatApiDate(dateString, 'long');
  }

  sameBranchContext(): string {
    const source = this.sourceLocation();
    if (!source) return '';
    const branch = source.city ? `${source.branchCode} · ${source.city}` : source.branchCode;
    return [branch, source.fiscalName].filter(Boolean).join(' · ');
  }

  shippingCountLabel(count: number | null | undefined): string {
    if (count == null || count <= 1) return '1 transferencia';
    return `${count} transferencias`;
  }

  shippingOptionLabel(shipping: Shipping): string {
    const date = shipping.shipping_date ? this.formatShippingDate(shipping.shipping_date) : '';
    const truck = shipping.truck_name || 'Sin unidad';
    const driver = shipping.driver_name || 'Sin chofer';
    const count = shipping.transfers?.length ?? 0;
    const cargo =
      count === 0 ? 'sin transferencias' : count === 1 ? '1 transferencia' : `${count} transferencias`;
    return [date, truck, driver, cargo].filter(Boolean).join(' · ');
  }

  sourceBatchId(line: TransferLine): string | undefined {
    return line.source_batch_id || line.source_inventory_batch_id;
  }

  destinationBatchId(line: TransferLine): string | undefined {
    return line.destination_batch_id || line.destination_inventory_batch_id;
  }

  openBatchDetail(batchId: string | undefined, event: Event): void {
    event.stopPropagation();
    if (!batchId) return;
    this.dialog.open(BatchDetailDialogComponent, {
      ...BATCH_DETAIL_DIALOG_OPTIONS,
      data: { batchId },
    });
  }

  openShipping(): void {
    const shippingId = this.transfer()?.shipping_id;
    if (!shippingId || !this.canReadShipping()) return;
    this.dialog
      .open(ShippingDetailDialogComponent, {
        width: '96vw',
        maxWidth: '1680px',
        maxHeight: '96vh',
        data: { shippingId },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result?.updated) this.reloadTransfer();
      });
  }

  editDriver(): void {
    const driver = this.selectedDriver();
    if (!driver) return;
    const ref = this.dialog.open(UserDetailModalComponent, {
      width: '840px',
      maxWidth: 'calc(100vw - 1rem)',
      maxHeight: '90vh',
      panelClass: 'custom-dialog-container',
      data: { user: driver, isNew: false },
    });
    ref.afterClosed().subscribe((saved) => {
      if (!saved) return;
      const keepId = driver.id;
      this.shippingService.getDrivers().subscribe({
        next: (users) => {
          this.drivers.set((users ?? []).filter((user) => this.isActiveDriver(user)));
          this.driverId.set(keepId);
        },
      });
    });
  }

  editTruck(): void {
    const truck = this.selectedTruck();
    if (!truck) return;
    const ref = this.dialog.open(TruckFormModalComponent, {
      width: '700px',
      maxWidth: '95vw',
      disableClose: true,
      data: { truck },
    });
    ref.afterClosed().subscribe((saved: Truck | null) => {
      if (!saved) return;
      const keepId = saved.id || truck.id;
      this.truckService.getTrucks(this.truckQuery()).subscribe({
        next: (res) => {
          this.trucks.set(res.data ?? []);
          this.truckId.set(keepId);
        },
      });
    });
  }

  markTitle(ready: boolean | null | undefined, missing: string[] | null | undefined): string {
    if (ready) return 'Carta porte completo';
    const detail = (missing ?? []).filter(Boolean).join(' · ');
    return detail ? `Carta porte no completo: ${detail}` : 'Carta porte no completo';
  }

  driverName(user: User): string {
    return [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
  }

  createShipping(): void {
    const transfer = this.transfer();
    const branchId = transfer?.source_warehouse?.billing_branch_id;
    if (!transfer || !branchId) {
      this.toast.error('La transferencia no tiene sucursal de origen');
      return;
    }
    const external = this.externalCarrier();
    if (!this.shippingDate()) {
      this.toast.error('Indica la fecha');
      return;
    }
    if (external && !this.carrierName().trim()) {
      this.toast.error('Indica el nombre del transportista');
      return;
    }
    if (!external && (!this.truckId() || !this.driverId())) {
      this.toast.error('Indica unidad y chofer, o marca transportista externo');
      return;
    }
    const truck = this.selectedTruck();
    if (!external && truck?.active_shipping_id) {
      this.toast.error(`Esa unidad está ${truckBusyLabel(truck)}. Elige otra.`);
      return;
    }
    this.savingShipping.set(true);
    this.shippingService
      .createShipping({
        shipping_date: this.shippingDate(),
        ...(external
          ? {
              is_external_carrier: true,
              external_carrier_name: this.carrierName().trim(),
              external_carrier_rfc: this.carrierRfc().trim() || undefined,
            }
          : { driver_id: this.driverId(), truck_id: this.truckId() }),
        billing_branch_id: branchId,
        notes: this.notes().trim() || undefined,
        orders: [],
        inventory_transfer_ids: [transfer.id],
      })
      .subscribe({
        next: () => {
          this.savingShipping.set(false);
          this.toast.success(`Envío creado para ${transfer.folio}`);
          this.reloadTransfer();
        },
        error: (err) => {
          this.savingShipping.set(false);
          this.toast.error(this.apiError(err, 'No se pudo crear el envío'));
        },
      });
  }

  addToExistingShipping(): void {
    const transfer = this.transfer();
    if (!transfer) return;
    if (!this.existingShippingId()) {
      this.toast.error('Elige un envío');
      return;
    }
    this.savingShipping.set(true);
    this.shippingService.addTransfers(this.existingShippingId(), [transfer.id]).subscribe({
      next: () => {
        this.savingShipping.set(false);
        this.toast.success(`${transfer.folio} se agregó al envío`);
        this.reloadTransfer();
      },
      error: (err) => {
        this.savingShipping.set(false);
        this.toast.error(this.apiError(err, 'No se pudo agregar al envío'));
      },
    });
  }

  private truckQuery() {
    return operatorTruckQuery(this.auth, this.includeOtherTrucks(), {
      status: 'active',
      limit: 100,
    });
  }

  showOtherBranchTrucks(): boolean {
    return userHasAssignedBranches(this.auth);
  }

  toggleOtherTrucks(): void {
    this.includeOtherTrucks.update((value) => !value);
    this.truckService.getTrucks(this.truckQuery()).subscribe({
      next: (res) => this.trucks.set(res.data ?? []),
    });
  }

  private loadShipOptions(): void {
    const branchId = this.transfer()?.source_warehouse?.billing_branch_id;
    this.loadingShipOptions.set(true);
    this.truckService.getTrucks(this.truckQuery()).subscribe({
      next: (res) => this.trucks.set(res.data ?? []),
      error: () => this.trucks.set([]),
    });
    this.shippingService.getDrivers().subscribe({
      next: (users) => this.drivers.set((users ?? []).filter((user) => this.isActiveDriver(user))),
      error: () => this.drivers.set([]),
    });
    if (!branchId) {
      this.openShippings.set([]);
      this.loadingShipOptions.set(false);
      return;
    }
    this.shippingService
      .getShippings({ status: 'Creado', billing_branch_id: branchId, limit: 100, page: 1 })
      .subscribe({
        next: (res) => {
          this.openShippings.set(res.data ?? []);
          this.loadingShipOptions.set(false);
        },
        error: () => {
          this.openShippings.set([]);
          this.loadingShipOptions.set(false);
        },
      });
  }

  private reloadTransfer(): void {
    this.changed = true;
    this.transferService.getTransferById(this.data.transferId).subscribe({
      next: (transfer) => this.transfer.set(transfer),
      error: (err) => this.toast.error(err?.message || 'No se pudo actualizar la transferencia'),
    });
  }

  private today(): string {
    const date = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  private isActiveDriver(user: User): boolean {
    const status =
      typeof user.status === 'string'
        ? user.status
        : (user.status as { name?: string; code?: string } | undefined)?.name ||
          (user.status as { code?: string } | undefined)?.code ||
          '';
    const flag = user.is_driver as unknown;
    const isDriver = flag === true || flag === 1 || flag === '1';
    return String(status).toLowerCase() !== 'inactive' && isDriver;
  }

  private apiError(err: { error?: { message?: string | string[] }; message?: string }, fallback: string): string {
    const message = err?.error?.message ?? err?.message;
    if (Array.isArray(message)) return message.join('. ');
    return message || fallback;
  }

  private lineBelongsTo(line: TransferLine, product: TransferProductSummary, productCount: number): boolean {
    if (!line.product_id) return productCount === 1;
    if (line.product_id !== product.product_id) return false;
    if (line.uom_id && product.uom_id && line.uom_id !== product.uom_id) return false;
    return true;
  }
}
