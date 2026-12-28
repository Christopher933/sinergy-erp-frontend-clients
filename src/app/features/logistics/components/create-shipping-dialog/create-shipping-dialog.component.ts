import { Component, Inject, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Check, CircleAlert, LucideAngularModule, X } from 'lucide-angular';
import { Subject, takeUntil } from 'rxjs';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import { User } from '../../../rbac-tenant-ui/models';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Branch } from '../../../settings/models/branch.model';
import { SalesOrder } from '../../../sales-orders/models/sales-order.model';
import {
  getSalesOrderListBranchLabel,
  getSalesOrderListCustomerName,
  getSalesOrderListFiscalLabel,
  getSalesOrderStatus,
  getSalesOrderTotal,
} from '../../../sales-orders/utils/sales-order-display.util';
import {
  StopAddressPickerDialogComponent,
  StopAddressPickerResult,
} from '../stop-address-picker-dialog/stop-address-picker-dialog.component';
import { Truck, truckBusyLabel, truckSelectLabel } from '../../models/truck.model';
import { UserDetailModalComponent } from '../../../rbac-tenant-ui/components/user-detail-modal/user-detail-modal.component';
import { TruckFormModalComponent } from '../truck-form-modal/truck-form-modal.component';
import {
  CreateShippingDto,
  ShippingOrderInput,
  ShippingOrigin,
  ShippingPreviewOrder,
  ShippingPreviewResult,
  ShippingRoutePoint,
} from '../../models/shipping.model';
import { TruckService } from '../../services/truck.service';
import { AuthService } from '../../../../core/services/auth.service';
import { operatorTruckQuery, userHasAssignedBranches } from '../../utils/truck-branch-scope.util';
import { ShippingService } from '../../services/shipping.service';
import { InventoryTransferService } from '../../../inventory/services/inventory-transfer.service';
import { fromTransferWarehouse, transferNeedsShipping } from '../../../inventory/utils/transfer-location.util';
import { InventoryTransfer } from '../../../inventory/models/inventory-transfer.model';
import { ShippingMapComponent } from '../shipping-map/shipping-map.component';
import { BranchLocationDialogComponent } from '../branch-location-dialog/branch-location-dialog.component';
import { ToastService } from '../../../../core/services/toast.service';

export interface CreateShippingDialogData {
  shippingDate?: string;
}

type WizardStep = 'info' | 'orders' | 'transfers' | 'preview';

interface WizardPanel {
  id: Exclude<WizardStep, 'preview'>;
  label: string;
}

@Component({
  selector: 'app-create-shipping-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    SearchComponent,
    LucideAngularModule,
    ShippingMapComponent,
    SpinnerComponent,
  ],
  templateUrl: './create-shipping-dialog.component.html',
  styleUrl: './create-shipping-dialog.component.scss',
})
export class CreateShippingDialogComponent implements OnInit, OnDestroy {
  readonly X = X;
  readonly Check = Check;
  readonly CircleAlert = CircleAlert;
  readonly truckSelectLabel = truckSelectLabel;
  readonly truckBusyLabel = truckBusyLabel;

  form: FormGroup;
  step = signal<WizardStep>('info');
  infoTried = signal(false);
  /** Transportista contratado: sin camión ni chofer propios. */
  externalCarrier = signal(false);
  fiscalConfigurations = signal<FiscalConfiguration[]>([]);
  branches = signal<Branch[]>([]);
  trucks = signal<Truck[]>([]);
  drivers = signal<User[]>([]);
  orders = signal<SalesOrder[]>([]);
  pendingTransfers = signal<InventoryTransfer[]>([]);
  preview = signal<ShippingPreviewResult | null>(null);

  loadingCatalogs = signal(false);
  loadingOrders = signal(false);
  previewing = signal(false);
  creating = signal(false);
  includeOtherTrucks = signal(false);

  selectedOrderIds = new Set<string>();
  selectedTransferIds = new Set<string>();
  orderSearch = '';
  orderPage = 1;
  orderTotalPages = 1;
  orderTotal = 0;

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private fiscalConfigurationService: FiscalConfigurationService,
    private branchService: BranchService,
    private truckService: TruckService,
    private auth: AuthService,
    private shippingService: ShippingService,
    private transferService: InventoryTransferService,
    private toast: ToastService,
    private dialog: MatDialog,
    public dialogRef: MatDialogRef<CreateShippingDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: CreateShippingDialogData
  ) {
    const today = this.toLocalDateString(new Date());
    this.form = this.fb.group({
      fiscal_configuration_id: ['', Validators.required],
      billing_branch_id: [{ value: '', disabled: true }, Validators.required],
      shipping_date: [data?.shippingDate || today, Validators.required],
      truck_id: ['', Validators.required],
      driver_id: ['', Validators.required],
      is_external_carrier: [false],
      external_carrier_name: [''],
      external_carrier_rfc: [''],
      notes: [''],
      cargo_kind: ['order_delivery'],
    });
  }

  ngOnInit(): void {
    this.loadCatalogs();
    this.form
      .get('fiscal_configuration_id')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((fiscalId) => this.onFiscalChange(fiscalId));
    this.form
      .get('billing_branch_id')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe(() => this.onBranchChange());
    this.form
      .get('is_external_carrier')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((external: boolean) => this.onExternalCarrierChange(!!external));
  }

  /** Con transportista externo no se piden camión ni chofer, sino el nombre del transportista. */
  private onExternalCarrierChange(external: boolean): void {
    this.externalCarrier.set(external);
    const crew = ['truck_id', 'driver_id'].map((name) => this.form.get(name)!);
    const carrierName = this.form.get('external_carrier_name')!;
    for (const control of crew) {
      control.setValidators(external ? null : Validators.required);
      control.updateValueAndValidity({ emitEvent: false });
    }
    carrierName.setValidators(external ? Validators.required : null);
    carrierName.updateValueAndValidity({ emitEvent: false });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private toLocalDateString(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private onFiscalChange(fiscalId: string | null): void {
    this.form.patchValue({ billing_branch_id: '' }, { emitEvent: false });
    this.branches.set([]);
    this.clearOrderSelection();
    this.orders.set([]);
    this.orderTotal = 0;
    this.orderTotalPages = 1;

    if (fiscalId) {
      this.form.get('billing_branch_id')?.enable({ emitEvent: false });
      this.loadBranches(fiscalId);
    } else {
      this.form.get('billing_branch_id')?.disable({ emitEvent: false });
    }
  }

  private onBranchChange(): void {
    this.clearOrderSelection();
    this.selectedTransferIds = new Set();
    this.orderPage = 1;
    this.loadOrders();
    this.loadPendingTransfers();
  }

  cargoKind(): string {
    return this.form.get('cargo_kind')?.value || 'order_delivery';
  }

  showsOrders(): boolean {
    return this.cargoKind() !== 'inventory_transfer';
  }

  showsTransfers(): boolean {
    return this.cargoKind() !== 'order_delivery';
  }

  setCargo(kind: 'order_delivery' | 'inventory_transfer' | 'mixed'): void {
    this.form.patchValue({ cargo_kind: kind });
    if (kind === 'order_delivery') this.selectedTransferIds = new Set();
    if (kind === 'inventory_transfer') this.clearOrderSelection();
  }

  wizardSteps(): WizardPanel[] {
    const steps: WizardPanel[] = [{ id: 'info', label: 'Información' }];
    if (this.showsOrders()) steps.push({ id: 'orders', label: 'Órdenes' });
    if (this.showsTransfers()) steps.push({ id: 'transfers', label: 'Transferencias' });
    return steps;
  }

  stepNumber(id: WizardPanel['id']): number {
    return this.wizardSteps().findIndex((item) => item.id === id);
  }

  isStepDone(id: WizardPanel['id']): boolean {
    const current = this.step();
    if (current === 'preview') return true;
    return this.stepNumber(id) < this.stepNumber(current as WizardPanel['id']);
  }

  primaryLabel(): string {
    const current = this.step();
    const steps = this.wizardSteps();
    const last = steps[steps.length - 1]?.id;
    if (current !== last) return 'Continuar';
    return this.showsOrders() ? 'Vista previa' : 'Crear viaje';
  }

  infoSummary(): string {
    const fiscalId = this.form.get('fiscal_configuration_id')?.value;
    const branchId = this.form.get('billing_branch_id')?.value;
    const fiscal = this.fiscalConfigurations().find((item) => item.id === fiscalId);
    const branch = this.branches().find((item) => item.id === branchId);
    return [fiscal ? this.fiscalLabel(fiscal) : '', branch ? this.branchLabel(branch) : '', this.form.get('shipping_date')?.value]
      .filter(Boolean)
      .join(' · ');
  }

  continueWizard(): void {
    const current = this.step();
    if (current === 'info') {
      this.infoTried.set(true);
      if (this.form.invalid) {
        this.form.markAllAsTouched();
        return;
      }
      const truck = this.selectedTruck();
      if (truck?.active_shipping_id) {
        this.notify(`Esa unidad está ${truckBusyLabel(truck)}. Elige otra.`);
        return;
      }
      const next = this.wizardSteps()[1];
      if (next) this.step.set(next.id);
      return;
    }
    if (current === 'orders') {
      if (!this.selectedOrderIds.size) {
        this.notify('Selecciona al menos una orden');
        return;
      }
      if (this.showsTransfers()) {
        this.step.set('transfers');
        return;
      }
      this.fetchPreview(true);
      return;
    }
    if (current === 'transfers') {
      if (!this.selectedTransferIds.size) {
        this.notify('Selecciona al menos una transferencia');
        return;
      }
      if (this.showsOrders()) {
        this.fetchPreview(true);
        return;
      }
      this.doCreate();
    }
  }

  goBack(): void {
    if (this.step() === 'preview') {
      const steps = this.wizardSteps();
      this.step.set(steps[steps.length - 1]?.id ?? 'info');
      return;
    }
    const steps = this.wizardSteps();
    const index = steps.findIndex((item) => item.id === this.step());
    if (index > 0) this.step.set(steps[index - 1].id);
  }

  private notify(message: string): void {
    this.toast.notify({ message, type: 'error', duration: 4000 });
  }

  selectedTruck(): Truck | undefined {
    return this.trucks().find((item) => item.id === this.form.get('truck_id')?.value);
  }

  truckMarkTitle(truck: Truck): string {
    if (truck.carta_porte_ready) return 'Carta porte completo';
    const missing = (truck.carta_porte_missing ?? []).join(' · ');
    return missing ? `Carta porte no completo: ${missing}` : 'Carta porte no completo';
  }

  driverMarkTitle(driver: User): string {
    if (driver.carta_porte_ready) return 'Carta porte completo';
    const missing = (driver.carta_porte_missing ?? []).join(' · ');
    return missing ? `Carta porte no completo: ${missing}` : 'Carta porte no completo';
  }

  editSelectedTruck(): void {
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
      this.truckService
        .getTrucks(this.truckQuery())
        .subscribe({
        next: (res) => {
          this.trucks.set(res.data ?? []);
          this.form.patchValue({ truck_id: keepId });
        },
      });
    });
  }

  selectedDriver(): User | undefined {
    return this.drivers().find((item) => item.id === this.form.get('driver_id')?.value);
  }

  editSelectedDriver(): void {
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
      this.shippingService.getDrivers().subscribe({
        next: (users) => {
          this.drivers.set(this.activeDrivers(users));
          this.form.patchValue({ driver_id: driver.id });
        },
      });
    });
  }

  toggleTransfer(id: string): void {
    if (this.selectedTransferIds.has(id)) this.selectedTransferIds.delete(id);
    else this.selectedTransferIds.add(id);
    this.selectedTransferIds = new Set(this.selectedTransferIds);
  }

  isTransferSelected(id: string): boolean {
    return this.selectedTransferIds.has(id);
  }

  // ── Lista de transferencias del paso 2 ─────────────────────────────────────
  /** Más antiguas primero: son las que llevan más tiempo esperando salir. */
  readonly sortedTransfers = computed(() =>
    [...this.pendingTransfers()].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    ),
  );

  get allTransfersSelected(): boolean {
    const list = this.pendingTransfers();
    return list.length > 0 && list.every((transfer) => this.selectedTransferIds.has(transfer.id));
  }

  toggleAllTransfers(): void {
    this.selectedTransferIds = this.allTransfersSelected
      ? new Set()
      : new Set(this.pendingTransfers().map((transfer) => transfer.id));
  }

  /** Días completos desde que se creó la transferencia. */
  transferAgeDays(transfer: InventoryTransfer): number {
    const created = new Date(transfer.created_at);
    if (Number.isNaN(created.getTime())) return 0;
    const start = new Date(created.getFullYear(), created.getMonth(), created.getDate()).getTime();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return Math.max(0, Math.round((today - start) / 86_400_000));
  }

  transferAgeLabel(transfer: InventoryTransfer): string {
    const days = this.transferAgeDays(transfer);
    if (days === 0) return 'Hoy';
    if (days === 1) return 'Ayer';
    return `Hace ${days} días`;
  }

  transferProductCount(transfer: InventoryTransfer): number {
    return transfer.products_count ?? transfer.products?.length ?? (transfer.product_name ? 1 : 0);
  }

  /** Nombres de los primeros productos para reconocer la transferencia de un vistazo. */
  transferProductsPreview(transfer: InventoryTransfer): string {
    const names = (transfer.products ?? []).map((product) => product.product_name).filter(Boolean);
    if (!names.length && transfer.product_name) names.push(transfer.product_name);
    const shown = names.slice(0, 2).join(' · ');
    const rest = this.transferProductCount(transfer) - Math.min(names.length, 2);
    return rest > 0 ? `${shown} +${rest}` : shown;
  }

  transferCreator(transfer: InventoryTransfer): string {
    return transfer.created_by_user?.name?.trim() || transfer.created_by_user?.email || 'Sin usuario';
  }

  transferCreatorInitials(transfer: InventoryTransfer): string {
    const parts = this.transferCreator(transfer).split(/s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
  }

  transferDestination(transfer: InventoryTransfer): string {
    const warehouse = transfer.destination_warehouse;
    const branch = warehouse?.billing_branch_city || warehouse?.billing_branch_code || '';
    return [warehouse?.name || 'Destino', branch].filter(Boolean).join(' · ');
  }

  private clearOrderSelection(): void {
    this.selectedOrderIds = new Set();
  }

  private loadPendingTransfers(): void {
    const branchId = this.form.get('billing_branch_id')?.value;
    if (!branchId) {
      this.pendingTransfers.set([]);
      return;
    }
    this.transferService
      .getTransfers(
        { status: 'pending', source_billing_branch_id: branchId },
        { page: 1, limit: 50 },
      )
      .subscribe({
        next: (res) =>
          this.pendingTransfers.set(
            (res.data ?? []).filter((transfer) =>
              transferNeedsShipping(
                fromTransferWarehouse(transfer.source_warehouse),
                fromTransferWarehouse(transfer.destination_warehouse),
              ),
            ),
          ),
        error: () => this.pendingTransfers.set([]),
      });
  }

  private loadCatalogs(): void {
    this.loadingCatalogs.set(true);
    this.fiscalConfigurationService
      .listFiscalConfigurations({ status: 'active', limit: 100 })
      .subscribe({
        next: (res) => this.fiscalConfigurations.set(Array.isArray(res) ? res : (res.data ?? [])),
        error: () => this.fiscalConfigurations.set([]),
      });
    this.truckService.getTrucks(this.truckQuery()).subscribe({
      next: (res) => this.trucks.set(res.data ?? []),
      error: () => this.trucks.set([]),
    });
    this.shippingService.getDrivers().subscribe({
      next: (users) => {
        this.drivers.set(this.activeDrivers(users));
        this.loadingCatalogs.set(false);
      },
      error: () => {
        this.drivers.set([]);
        this.loadingCatalogs.set(false);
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

  private loadBranches(fiscalConfigId: string): void {
    this.branchService.getBranches(fiscalConfigId).subscribe({
      next: (branches) => this.branches.set(Array.isArray(branches) ? branches : []),
      error: () => this.branches.set([]),
    });
  }

  loadOrders(): void {
    const billingBranchId = this.form.get('billing_branch_id')?.value;
    const fiscalConfigurationId = this.form.get('fiscal_configuration_id')?.value;
    if (!billingBranchId) {
      this.orders.set([]);
      this.orderTotal = 0;
      this.orderTotalPages = 1;
      return;
    }
    this.loadingOrders.set(true);
    this.shippingService
      .getAvailableOrders({
        billing_branch_id: billingBranchId,
        fiscal_configuration_id: fiscalConfigurationId || undefined,
        search: this.orderSearch || undefined,
        page: this.orderPage,
        limit: 50,
      })
      .subscribe({
        next: (res) => {
          this.orders.set(res.data ?? []);
          this.orderTotalPages = Math.max(1, res.totalPages || 1);
          this.orderTotal = res.total ?? res.data?.length ?? 0;
          this.loadingOrders.set(false);
        },
        error: () => {
          this.orders.set([]);
          this.orderTotal = 0;
          this.loadingOrders.set(false);
        },
      });
  }

  onOrderSearch(term: string): void {
    this.orderSearch = term;
    this.orderPage = 1;
    this.loadOrders();
  }

  toggleOrder(id: string): void {
    if (this.selectedOrderIds.has(id)) this.selectedOrderIds.delete(id);
    else this.selectedOrderIds.add(id);
    this.selectedOrderIds = new Set(this.selectedOrderIds);
  }

  isSelected(id: string): boolean {
    return this.selectedOrderIds.has(id);
  }

  fiscalLabel(fc: FiscalConfiguration): string {
    return fc.razon_social?.trim() || 'Sin razón social';
  }

  branchLabel(branch: Branch): string {
    return branch.name?.trim() || branch.code?.trim() || branch.display_name?.trim() || '—';
  }

  driverLabel(user: User): string {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    return name || user.email;
  }

  private activeDrivers(users: User[]): User[] {
    return users.filter((user) => {
      const status =
        typeof user.status === 'string'
          ? user.status
          : (user.status as { name?: string; code?: string } | undefined)?.name ||
            (user.status as { code?: string } | undefined)?.code ||
            '';
      const driver = user.is_driver as unknown;
      const isDriver = driver === true || driver === 1 || driver === '1';
      return String(status).toLowerCase() !== 'inactive' && String(status).toLowerCase() !== 'deleted' && isDriver;
    });
  }

  orderFolio(order: SalesOrder): string {
    return order.folio || order.id.slice(0, 8);
  }

  orderCustomer(order: SalesOrder): string {
    const nested = getSalesOrderListCustomerName(order, '');
    if (nested && nested !== 'N/A') return nested;
    const raw = String((order as SalesOrder & { customer_name?: string }).customer_name || '').trim();
    return raw || 'Cliente';
  }

  orderFiscal(order: SalesOrder): string {
    return getSalesOrderListFiscalLabel(order);
  }

  orderBranch(order: SalesOrder): string {
    const fromUtil = getSalesOrderListBranchLabel(order);
    if (fromUtil !== '—') return fromUtil;
    return (
      order.billing_branch?.display_name?.trim() ||
      order.billing_branch?.code?.trim() ||
      '—'
    );
  }

  orderStatus(order: SalesOrder): string {
    return String(getSalesOrderStatus(order) || '—');
  }

  orderTotalLabel(order: SalesOrder): string {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(
      getSalesOrderTotal(order)
    );
  }

  close(): void {
    this.dialogRef.close();
  }

  backToForm(): void {
    this.goBack();
  }

  /** Hint inicial; el back reordena por distancia. Conserva la dirección ya elegida. */
  private buildOrdersPayloadFromSelection(): ShippingOrderInput[] {
    const chosen = new Map(
      (this.preview()?.orders ?? []).map((order) => [
        order.sales_order_id,
        order.customer_address_id,
      ])
    );
    return Array.from(this.selectedOrderIds).map((sales_order_id, index) => {
      const item: ShippingOrderInput = {
        sales_order_id,
        stop_sequence: index + 1,
      };
      const addressId = chosen.get(sales_order_id);
      if (addressId != null && addressId !== '') {
        item.customer_address_id = Number(addressId);
      }
      return item;
    });
  }

  /** Usa orden y customer_address_id del preview enriquecido. */
  private buildOrdersPayloadFromPreview(): ShippingOrderInput[] {
    const orders = this.preview()?.orders ?? [];
    if (!orders.length) return this.buildOrdersPayloadFromSelection();
    return orders.map((o, index) => {
      const item: ShippingOrderInput = {
        sales_order_id: o.sales_order_id,
        stop_sequence: o.stop_sequence ?? index + 1,
      };
      if (o.customer_address_id != null && o.customer_address_id !== '') {
        item.customer_address_id = o.customer_address_id;
      }
      return item;
    });
  }

  runPreview(): void {
    this.continueWizard();
  }

  /** Re-llama preview sin validar de nuevo el form (tras editar GPS). */
  refreshPreview(): void {
    this.fetchPreview(false);
  }

  private fetchPreview(switchToPreviewStep: boolean): void {
    const value = this.form.getRawValue();
    this.previewing.set(true);
    this.shippingService
      .preview({
        billing_branch_id: value.billing_branch_id,
        orders: this.buildOrdersPayloadFromSelection(),
      })
      .subscribe({
        next: (res) => {
          this.previewing.set(false);
          const data = this.normalizePreview(res.data);
          this.preview.set(data);
          if (switchToPreviewStep) this.step.set('preview');
        },
        error: (err) => {
          this.previewing.set(false);
          const message = Array.isArray(err?.error?.message)
            ? err.error.message.join(', ')
            : err?.error?.message || 'No se pudo estimar el envío';
          this.toast.notify({ message, type: 'error', duration: 6000 });
        },
      });
  }

  private normalizePreview(data: ShippingPreviewResult): ShippingPreviewResult {
    const orders = (data.orders ?? []).map((o) => ({
      ...o,
      delivery_latitude: o.delivery_latitude ?? o.latitude,
      delivery_longitude: o.delivery_longitude ?? o.longitude,
    }));
    const missingStops = orders.filter((o) => o.location_status === 'without_location').length;
    const originMissing =
      data.origin_missing_location === true ||
      data.origin?.location_status === 'without_location';
    return {
      ...data,
      orders,
      missing_location_count: data.missing_location_count ?? missingStops + (originMissing ? 1 : 0),
      origin_missing_location: originMissing,
    };
  }

  originLabel(origin?: ShippingOrigin | null): string {
    return origin?.name || origin?.warehouse_name || 'Sucursal';
  }

  originLetter(origin?: ShippingOrigin | null): string {
    return origin?.label || 'A';
  }

  stopLetter(order: ShippingPreviewOrder, index: number): string {
    return order.label || String.fromCharCode(66 + index);
  }

  isOriginMissing(): boolean {
    const p = this.preview();
    return !!p?.origin_missing_location || p?.origin?.location_status === 'without_location';
  }

  isSelectedAddress(order: ShippingPreviewOrder, addressId: number): boolean {
    return String(order.customer_address_id ?? '') === String(addressId);
  }

  selectStopAddress(order: ShippingPreviewOrder, addressId: number): void {
    if (this.isSelectedAddress(order, addressId) || this.previewing()) return;
    const current = this.preview();
    if (!current) return;
    this.preview.set({
      ...current,
      orders: current.orders.map((item) =>
        item.sales_order_id === order.sales_order_id
          ? { ...item, customer_address_id: addressId }
          : item
      ),
    });
    this.fetchPreview(false);
  }

  stopNeedsAddress(order: ShippingPreviewOrder): boolean {
    return order.location_status === 'without_location' && !order.customer_address_id;
  }

  stopNeedsGps(order: ShippingPreviewOrder): boolean {
    return order.location_status === 'without_location' && !!order.customer_address_id;
  }

  formatKm(km: number | null | undefined): string {
    return typeof km === 'number' && !Number.isNaN(km) ? `${km.toFixed(1)} km` : '—';
  }

  selectedDriverName(): string {
    const id = this.form.get('driver_id')?.value;
    const user = this.drivers().find((d) => d.id === id);
    return user ? this.driverLabel(user) : '—';
  }

  selectedTruckName(): string {
    const id = this.form.get('truck_id')?.value;
    const truck = this.trucks().find((t) => t.id === id);
    return truck ? truckSelectLabel(truck) : '—';
  }

  routePoints(): ShippingRoutePoint[] {
    return this.preview()?.route_points ?? [];
  }

  openEditOrigin(): void {
    const origin = this.preview()?.origin;
    const fiscalConfigId =
      origin?.fiscal_configuration_id || this.form.get('fiscal_configuration_id')?.value;
    const branchId = origin?.billing_branch_id || this.form.get('billing_branch_id')?.value;
    if (!fiscalConfigId || !branchId) return;
    const ref = this.dialog.open(BranchLocationDialogComponent, {
      width: '960px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        fiscalConfigId,
        branchId,
        branchName: this.originLabel(origin),
      },
    });
    ref.afterClosed().subscribe((ok) => {
      if (ok) this.refreshPreview();
    });
  }

  selectedAddressLine(order: ShippingPreviewOrder): string {
    const selected = order.customer_addresses?.find(
      (item) => String(item.id) === String(order.customer_address_id ?? ''),
    );
    if (selected) {
      return `${selected.type_label || 'Dirección'} · ${selected.address_summary || 'Sin calle'}`;
    }
    return order.address_summary || 'Sin dirección';
  }

  openAddressPicker(order: ShippingPreviewOrder): void {
    const customerId = order.customer_id;
    if (customerId == null || this.previewing()) return;
    const ref = this.dialog.open(StopAddressPickerDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'stop-address-picker-panel',
      data: {
        customerId: String(customerId),
        customerName: order.customer_name || 'Cliente',
        selectedId: order.customer_address_id ?? null,
        addresses: order.customer_addresses ?? [],
      },
    });
    ref.afterClosed().subscribe((result: StopAddressPickerResult | undefined) => {
      if (!result) return;
      if (typeof result.addressId === 'number' && !this.isSelectedAddress(order, result.addressId)) {
        this.selectStopAddress(order, result.addressId);
        return;
      }
      if (result.locationChanged) this.refreshPreview();
    });
  }

  create(): void {
    const preview = this.preview();
    const missing = preview?.missing_location_count ?? 0;
    const originMissing = this.isOriginMissing();
    if (missing > 0 || originMissing) {
      const ref = this.dialog.open(ConfirmDialogComponent, {
        width: '440px',
        data: {
          title: 'Ubicaciones incompletas',
          message:
            'Hay paradas o sucursal sin GPS; la distancia será parcial. ¿Crear de todos modos?',
          confirmText: 'Crear viaje',
          cancelText: 'Volver',
        },
      });
      ref.afterClosed().subscribe((ok) => {
        if (ok) this.doCreate();
      });
      return;
    }
    this.doCreate();
  }

  private doCreate(): void {
    const value = this.form.getRawValue();
    const body: CreateShippingDto = {
      shipping_date: value.shipping_date,
      ...(value.is_external_carrier
        ? {
            is_external_carrier: true,
            external_carrier_name: (value.external_carrier_name || '').trim(),
            external_carrier_rfc: (value.external_carrier_rfc || '').trim() || undefined,
          }
        : { driver_id: value.driver_id, truck_id: value.truck_id }),
      billing_branch_id: value.billing_branch_id,
      notes: value.notes?.trim() || undefined,
      orders: this.cargoKind() === 'inventory_transfer' ? [] : this.buildOrdersPayloadFromPreview(),
      inventory_transfer_ids: this.showsTransfers() ? [...this.selectedTransferIds] : [],
    };
    this.creating.set(true);
    this.shippingService.createShipping(body).subscribe({
      next: (res) => {
        this.creating.set(false);
        this.toast.notify({
          message: res.message || 'Viaje creado',
          type: 'success',
          duration: 4000,
        });
        this.dialogRef.close({ created: true, shipping: res.shipping });
      },
      error: (err) => {
        this.creating.set(false);
        const message = Array.isArray(err?.error?.message)
          ? err.error.message.join(', ')
          : err?.error?.message || 'No se pudo crear el viaje';
        this.toast.notify({ message, type: 'error', duration: 6000 });
      },
    });
  }

  prevOrderPage(): void {
    if (this.orderPage <= 1) return;
    this.orderPage -= 1;
    this.loadOrders();
  }

  nextOrderPage(): void {
    if (this.orderPage >= this.orderTotalPages) return;
    this.orderPage += 1;
    this.loadOrders();
  }

  previewOrders(): ShippingPreviewOrder[] {
    return this.preview()?.orders ?? [];
  }
}
