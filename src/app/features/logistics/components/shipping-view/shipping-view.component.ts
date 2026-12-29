import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { MatDialog } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { Router } from '@angular/router';
import { Subject, firstValueFrom, takeUntil } from 'rxjs';
import { GoogleMapsLoaderService } from '../../../../core/services/google-maps-loader.service';
import { CartaPorteRoutePoint } from '../../services/shipping.service';
import { ArrowRight, ArrowRightLeft, Check, CircleAlert, Locate, LucideAngularModule, MapPin, Plus, RefreshCw, Warehouse, X } from 'lucide-angular';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { ApiDatePipe } from '../../../../core/pipes/api-date.pipe';
import { AuthService } from '../../../../core/services/auth.service';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import {
  StopAddressPickerDialogComponent,
  StopAddressPickerResult,
} from '../stop-address-picker-dialog/stop-address-picker-dialog.component';
import { Truck, truckBusyLabel, truckSelectLabel } from '../../models/truck.model';
import { TruckFormModalComponent } from '../truck-form-modal/truck-form-modal.component';
import { TruckService } from '../../services/truck.service';
import { User } from '../../../rbac-tenant-ui/models';
import { UserDetailModalComponent } from '../../../rbac-tenant-ui/components/user-detail-modal/user-detail-modal.component';
import { UserService } from '../../../rbac-tenant-ui/services/user.service';
import { DELIVERY_STATUS_LABELS, DELIVERY_STATUS_TONES } from '../../models/delivery.model';
import { MoveStopDialogComponent, MoveStopDialogData } from '../move-stop-dialog/move-stop-dialog.component';
import { DELIVERY_BILLING_PERMISSIONS, GPS_TRACKING_PERMISSIONS, SHIPPING_PERMISSIONS } from '../../config/permissions.config';
import { GpsTrackingService } from '../../services/gps-tracking.service';
import { ShippingMapComponent, ShippingMapVehicle } from '../shipping-map/shipping-map.component';
import {
  Shipping,
  ShippingStatus,
  ShippingStop,
  ShippingTransfer,
  countMissingGps,
  enrichShippingStop,
  getNextShippingStatuses,
  getShippingStatusColors,
  normalizeShippingStatusKey,
} from '../../models/shipping.model';
import { ShippingService } from '../../services/shipping.service';
import { DeliveryBillingService } from '../../services/delivery-billing.service';
import { printPdfs } from '../../utils/print-pdfs.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { operatorTruckQuery, userHasAssignedBranches } from '../../utils/truck-branch-scope.util';
import { AddShippingStopsDialogComponent } from '../add-shipping-stops-dialog/add-shipping-stops-dialog.component';
import { AddShippingTransfersDialogComponent } from '../add-shipping-transfers-dialog/add-shipping-transfers-dialog.component';
import { BranchLocationDialogComponent } from '../branch-location-dialog/branch-location-dialog.component';
import { shippingRouteLabels } from '../../utils/trip-card.util';
import { ToastService } from '../../../../core/services/toast.service';
import { InventoryTransferService } from '../../../inventory/services/inventory-transfer.service';
import { InventoryTransfer } from '../../../inventory/models/inventory-transfer.model';
import { transferStatusLabel } from '../../../inventory/utils/transfer-status.util';

import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import { StampingEnvironmentBadgeComponent } from '../../../settings/components/stamping-environment-badge/stamping-environment-badge.component';
@Component({
  selector: 'app-shipping-view',
  standalone: true,
  imports: [
    StampingEnvironmentBadgeComponent, CommonModule,
    FormsModule,
    HasPermissionDirective,
    LucideAngularModule,
    MatTooltipModule,
    ShippingMapComponent,
    SpinnerComponent,
    ApiDatePipe,
  ],
  templateUrl: './shipping-view.component.html',
  styleUrl: './shipping-view.component.scss',
})
export class ShippingViewComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) shippingId!: string;
  @Input() active = true;
  @Input() embedded = false;
  @Input() currentSalesOrderId: string | null = null;
  @Input() allowOpenOrderDetail = true;
  @Input() showClose = false;

  @Output() shippingUpdated = new EventEmitter<Shipping>();
  @Output() closed = new EventEmitter<void>();

  readonly MapPin = MapPin;
  readonly Locate = Locate;
  readonly Plus = Plus;
  readonly RefreshCw = RefreshCw;
  readonly X = X;
  readonly Check = Check;
  readonly CircleAlert = CircleAlert;
  readonly Warehouse = Warehouse;
  readonly ArrowRight = ArrowRight;
  readonly ArrowRightLeft = ArrowRightLeft;
  readonly deliveryLabels = DELIVERY_STATUS_LABELS;
  readonly deliveryTones = DELIVERY_STATUS_TONES;
  readonly permissions = SHIPPING_PERMISSIONS;

  panel = signal<'route' | 'carta'>('route');
  shipping = signal<Shipping | null>(null);
  trucks = signal<Truck[]>([]);
  drivers = signal<User[]>([]);
  includeOtherTrucks = signal(false);
  crewSaving = signal(false);
  stops = signal<ShippingStop[]>([]);
  loading = signal(false);
  statusUpdating = signal(false);
  recalculating = signal(false);
  addressUpdating = signal(false);
  errorMessage = signal<string | null>(null);
  vehicle = signal<ShippingMapVehicle | null>(null);
  focusedPointId = signal<string | null>(null);
  /** Qué dato de la tripulación se está cambiando (muestra el select en su tarjeta). */
  editingCrew = signal<'driver' | 'truck' | null>(null);
  /** Tarjeta de detalle de la transferencia elegida en el mapa o en el itinerario. */
  selectedTransferId = signal<string | null>(null);
  transferInfo = signal<InventoryTransfer | null>(null);
  transferInfoLoading = signal(false);

  @ViewChild(ShippingMapComponent) private routeMap?: ShippingMapComponent;

  private destroy$ = new Subject<void>();
  private loadedForId: string | null = null;
  private vehicleTimer: ReturnType<typeof setInterval> | null = null;
  private trackedTruckId: string | null = null;

  constructor(
    private shippingService: ShippingService,
    private truckService: TruckService,
    private userService: UserService,
    private gpsTracking: GpsTrackingService,
    private auth: AuthService,
    private toastService: ToastService,
    private transferService: InventoryTransferService,
    private dialog: MatDialog,
    private router: Router
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.active || !this.shippingId) return;
    if (changes['shippingId'] && this.shippingId !== this.loadedForId) {
      this.panel.set('route');
    }
    const idChanged = changes['shippingId'] && this.shippingId !== this.loadedForId;
    const becameActive = changes['active'] && this.active && !changes['active'].previousValue;
    if (idChanged || becameActive || (changes['shippingId'] && this.active)) {
      this.loadCrewCatalogs();
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.clearVehicleTimer();
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    if (!this.shippingId) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.shippingService
      .getShipping(this.shippingId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (shipping) => {
          this.applyShipping(shipping);
          this.loadedForId = this.shippingId;
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.shipping.set(null);
          this.stops.set([]);
          const message =
            err?.status === 404
              ? 'No encontrado'
              : err?.error?.message || 'Error al cargar el envío';
          this.errorMessage.set(message);
        },
      });
  }

  private applyShipping(incoming: Shipping): void {
    // Algunas respuestas (p. ej. timbrar carta porte) traen el viaje sin paradas ni traspasos:
    // se conservan los del viaje en pantalla para que el itinerario no quede vacío.
    const current = this.shipping();
    const sameTrip = !!current && current.id === incoming.id;
    const shipping: Shipping = {
      ...incoming,
      stops: incoming.stops ?? (sameTrip ? current!.stops : undefined),
      transfers: incoming.transfers ?? (sameTrip ? current!.transfers : undefined),
    };
    const stops = (shipping.stops ?? [])
      .slice()
      .sort((a, b) => (a.stop_sequence ?? 0) - (b.stop_sequence ?? 0))
      .map(enrichShippingStop);
    this.shipping.set({ ...shipping, stops });
    this.stops.set(stops);
    if (!this.pesoKg && shipping.carta_porte_peso_kg != null) {
      this.pesoKg = String(shipping.carta_porte_peso_kg);
    }
    this.trackVehicle(shipping);
  }

  canReassignCrew(shipping: Shipping): boolean {
    if (shipping.status !== 'Creado' && shipping.status !== 'En Ruta') return false;
    return !(shipping.carta_porte_uuid && shipping.carta_porte_environment !== 'demo');
  }

  /** Misma regla que la tripulación, y la orden sin iniciar ni reportar por el chofer. */
  canMoveStop(stop: ShippingStop): boolean {
    const shipping = this.shipping();
    return (
      !!shipping &&
      this.canReassignCrew(shipping) &&
      !shipping.return_started_at &&
      !stop.delivery_started_at &&
      !stop.delivery_status &&
      !stop.approved_status
    );
  }

  openMoveStop(stop: ShippingStop): void {
    const shipping = this.shipping();
    const billingBranchId = shipping?.origin_billing_branch_id || shipping?.origin?.billing_branch_id;
    if (!shipping || !billingBranchId) return;
    const data: MoveStopDialogData = {
      shippingId: shipping.id,
      billingBranchId,
      salesOrderId: stop.sales_order_id,
      orderLabel: `${this.stopLabel(stop)} · ${stop.customer_name || 'Cliente'}`,
    };
    this.dialog
      .open(MoveStopDialogComponent, { width: '480px', maxWidth: '95vw', maxHeight: '90vh', data })
      .afterClosed()
      .subscribe((updated?: Shipping) => {
        if (!updated) return;
        this.applyShipping(updated);
        this.shippingUpdated.emit(updated);
        this.toastService.notify({ message: 'Orden movida. Se avisó al chofer.', type: 'success', duration: 4000 });
      });
  }

  driverOptions(): User[] {
    const list = this.drivers();
    const current = this.shipping();
    if (!current?.driver_id || list.some((item) => item.id === current.driver_id)) return list;
    return [
      {
        id: current.driver_id,
        email: '',
        status: 'active',
        first_name: current.driver_name || 'Chofer',
        carta_porte_ready: current.driver_carta_porte_ready,
        carta_porte_missing: current.driver_carta_porte_missing,
      },
      ...list,
    ];
  }

  truckOptions(): Truck[] {
    const list = this.trucks();
    const current = this.shipping();
    if (!current?.truck_id || list.some((item) => item.id === current.truck_id)) return list;
    return [
      {
        id: current.truck_id,
        name: current.truck_name || 'Camión',
        placa: current.truck_placa || '',
        status: 'active',
        carta_porte_ready: current.truck_carta_porte_ready,
        carta_porte_missing: current.truck_carta_porte_missing,
      },
      ...list,
    ];
  }

  driverOptionLabel(user: User): string {
    return [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email || 'Chofer';
  }

  truckOptionLabel(truck: Truck): string {
    const currentId = this.shipping()?.id;
    const busy =
      truck.active_shipping_id && truck.active_shipping_id !== currentId
        ? ` · ${truckBusyLabel(truck)}`
        : '';
    return `${truckSelectLabel(truck)}${busy}`;
  }

  crewDriverReady(shipping: Shipping): boolean {
    const driver = this.drivers().find((item) => item.id === shipping.driver_id);
    if (driver) return driver.carta_porte_ready === true;
    return shipping.driver_carta_porte_ready === true;
  }

  crewTruckReady(shipping: Shipping): boolean {
    const truck = this.trucks().find((item) => item.id === shipping.truck_id);
    if (truck) return truck.carta_porte_ready === true;
    return shipping.truck_carta_porte_ready === true;
  }

  crewDriverStatus(shipping: Shipping): string {
    return this.crewStatus(
      this.crewDriverReady(shipping),
      this.drivers().find((item) => item.id === shipping.driver_id)?.carta_porte_missing ??
        shipping.driver_carta_porte_missing,
    );
  }

  crewTruckStatus(shipping: Shipping): string {
    return this.crewStatus(
      this.crewTruckReady(shipping),
      this.trucks().find((item) => item.id === shipping.truck_id)?.carta_porte_missing ??
        shipping.truck_carta_porte_missing,
    );
  }

  changeCrewDriver(driverId: string): void {
    const current = this.shipping();
    if (!current?.truck_id || !driverId || driverId === current.driver_id) return;
    this.saveCrew(driverId, current.truck_id);
  }

  changeCrewTruck(truckId: string): void {
    const current = this.shipping();
    if (!current?.driver_id || !truckId || truckId === current.truck_id) return;
    this.saveCrew(current.driver_id, truckId);
  }

  editCrewDriver(): void {
    const driverId = this.shipping()?.driver_id;
    if (!driverId) return;
    const known = this.drivers().find((item) => item.id === driverId);
    if (known) {
      this.openDriverEditor(known);
      return;
    }
    this.userService.getUserById(driverId).subscribe({
      next: (user) => this.openDriverEditor(user),
      error: () => this.toast('No se pudo abrir el chofer', 'error'),
    });
  }

  editCrewTruck(): void {
    const truckId = this.shipping()?.truck_id;
    if (!truckId) return;
    const known = this.trucks().find((item) => item.id === truckId);
    if (known) {
      this.openTruckEditor(known);
      return;
    }
    this.truckService.getTruck(truckId).subscribe({
      next: (truck) => this.openTruckEditor(truck),
      error: () => this.toast('No se pudo abrir el camión', 'error'),
    });
  }

  private openDriverEditor(driver: User): void {
    this.dialog
      .open(UserDetailModalComponent, {
        width: '840px',
        maxWidth: 'calc(100vw - 1rem)',
        maxHeight: '90vh',
        panelClass: 'custom-dialog-container',
        data: { user: driver, isNew: false },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.loadCrewCatalogs();
        this.load();
      });
  }

  private openTruckEditor(truck: Truck): void {
    this.dialog
      .open(TruckFormModalComponent, {
        width: '700px',
        maxWidth: '95vw',
        disableClose: true,
        data: { truck },
      })
      .afterClosed()
      .subscribe((saved: Truck | null) => {
        if (!saved) return;
        this.loadCrewCatalogs();
        this.load();
      });
  }

  private crewStatus(ready: boolean, missing: string[] | null | undefined): string {
    if (ready) return 'Carta porte completo';
    const detail = (missing ?? []).filter(Boolean).join(' · ');
    return detail ? `Carta porte no completo: ${detail}` : 'Carta porte no completo';
  }

  private saveCrew(driverId: string, truckId: string): void {
    const current = this.shipping();
    if (!current) return;
    const hadDemoStamp = current.carta_porte_environment === 'demo' && !!current.carta_porte_uuid;
    this.crewSaving.set(true);
    this.shippingService.updateCrew(current.id, driverId, truckId).subscribe({
      next: (res) => {
        this.crewSaving.set(false);
        this.editingCrew.set(null);
        this.applyShipping(res.shipping);
        this.shippingUpdated.emit(res.shipping);
        this.toast(
          hadDemoStamp
            ? 'Chofer y camión actualizados. La carta porte de prueba se quitó para volver a generarla.'
            : 'Chofer y camión actualizados',
          'success',
        );
      },
      error: (err) => {
        this.crewSaving.set(false);
        this.toast(this.apiMessage(err, 'No se pudo cambiar el chofer o el camión'), 'error');
        this.load();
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
    this.loadCrewCatalogs();
  }

  private loadCrewCatalogs(): void {
    this.truckService.getTrucks(this.truckQuery()).subscribe({
      next: (res) => this.trucks.set(res.data ?? []),
      error: () => this.trucks.set([]),
    });
    this.shippingService.getDrivers().subscribe({
      next: (users) => this.drivers.set((users ?? []).filter((user) => this.isActiveDriver(user))),
      error: () => this.drivers.set([]),
    });
  }

  private isActiveDriver(user: User): boolean {
    const status =
      typeof user.status === 'string'
        ? user.status
        : user.status?.name || user.status?.code || '';
    const flag = user.is_driver as unknown;
    const isDriver = flag === true || flag === 1 || flag === '1';
    const code = String(status).toLowerCase();
    return code !== 'inactive' && code !== 'deleted' && isDriver;
  }

  private trackVehicle(shipping: Shipping): void {
    const truckId = shipping.truck_id || null;
    if (!this.auth.hasPermission(GPS_TRACKING_PERMISSIONS.read) || !truckId) {
      this.clearVehicleTimer();
      this.trackedTruckId = null;
      this.vehicle.set(null);
      return;
    }
    if (this.trackedTruckId === truckId && this.vehicleTimer) return;
    this.trackedTruckId = truckId;
    this.clearVehicleTimer();
    const pull = () => {
      this.gpsTracking
        .getPositions(truckId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response) => {
            const unit = (response.units ?? []).find(
              (row) => Number.isFinite(Number(row.latitude)) && Number.isFinite(Number(row.longitude))
            );
            if (!unit) {
              this.vehicle.set(null);
              return;
            }
            this.vehicle.set({
              lat: Number(unit.latitude),
              lng: Number(unit.longitude),
              title: unit.truck_name || unit.name,
              speedKmh: unit.speed,
              speedMeasure: unit.speed_measure,
              heading: unit.heading,
              ignition: unit.ignition,
              reportedAt: this.formatReportedAt(unit.reported_at),
              address: unit.address,
            });
          },
          error: () => this.vehicle.set(null),
        });
    };
    pull();
    this.vehicleTimer = setInterval(pull, 45000);
  }

  private clearVehicleTimer(): void {
    if (this.vehicleTimer) {
      clearInterval(this.vehicleTimer);
      this.vehicleTimer = null;
    }
  }

  private formatReportedAt(value: string | null | undefined): string | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('es-MX', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }

  gpsSummary() {
    return countMissingGps(this.shipping());
  }

  isOriginMissing(): boolean {
    return this.gpsSummary().originMissing;
  }

  statusColors(status: string | null | undefined) {
    return getShippingStatusColors(status);
  }

  // ---- Facturación antes de salir (solo empresas con esa etapa) ----
  private readonly deliveryBilling = inject(DeliveryBillingService);
  readonly printingSheet = signal(false);

  /** Por qué todavía no puede iniciar. Vacío = puede salir, o la empresa no usa esta etapa. */
  missingDocuments(): string {
    const documents = this.shipping()?.departure_documents;
    if (!documents?.missing.length || !this.isCreado()) return '';
    return `Falta factura o remisión de ${documents.missing.join(', ')}. Facturación la genera antes de iniciar.`;
  }

  canPrintSheet(): boolean {
    const documents = this.shipping()?.departure_documents;
    return !!documents?.total && !documents.missing.length && this.auth.hasPermission(DELIVERY_BILLING_PERMISSIONS.read);
  }

  /** Hoja con los folios, seguida de cada factura y remisión. */
  async printSheet(): Promise<void> {
    if (this.printingSheet()) return;
    this.printingSheet.set(true);
    try {
      const files = [await firstValueFrom(this.deliveryBilling.driverSheet(this.shippingId))];
      for (const id of new Set(this.stops().map((stop) => stop.sales_order_id))) {
        files.push(await firstValueFrom(this.deliveryBilling.documentPdf(id, this.shippingId)));
      }
      await printPdfs(files);
    } catch (error) {
      this.toastService.notify({
        message: resolveHttpErrorMessage(error as never, 'No se pudo preparar la hoja'),
        type: 'error',
        duration: 6000,
      });
    } finally {
      this.printingSheet.set(false);
    }
  }

  nextStatuses(): ShippingStatus[] {
    return getNextShippingStatuses(this.shipping()?.status);
  }

  isCreado(): boolean {
    return normalizeShippingStatusKey(this.shipping()?.status) === 'creado';
  }

  isCurrentStop(stop: ShippingStop): boolean {
    return !!this.currentSalesOrderId && stop.sales_order_id === this.currentSalesOrderId;
  }

  transferSummary(shipping: Shipping): string {
    return (shipping.transfers ?? [])
      .map((transfer) => {
        const dest = transfer.destination_warehouse_name
          ? ` → ${transfer.destination_warehouse_name}`
          : '';
        return `${transfer.folio}${dest}`;
      })
      .join(' · ');
  }

  originLabel(): string {
    return shippingRouteLabels(this.shipping()).origin;
  }

  destinationLabel(): string {
    return shippingRouteLabels(this.shipping()).destination;
  }

  stopLabel(stop: ShippingStop): string {
    return stop.folio || stop.order_number || stop.sales_order_id?.slice(0, 8) || 'OV';
  }

  locateTitle(canLocate: boolean): string {
    return canLocate ? 'Ubicar en el mapa' : 'Sin ubicación para mostrar en el mapa';
  }

  locate(pointId: string): void {
    this.focusedPointId.set(pointId);
    if (pointId.startsWith('transfer:')) this.selectTransfer(pointId.slice('transfer:'.length));
    if (this.routeMap?.focus(pointId)) return;
    this.toastService.notify({
      message: 'Esa parada no tiene ubicación en el mapa',
      type: 'error',
      duration: 4000,
    });
  }

  onLocateFailed(): void {
    this.toastService.notify({
      message: 'No se encontró esa dirección en el mapa',
      type: 'error',
      duration: 4000,
    });
  }

  transferSequence(index: number): number {
    const last = this.stops().reduce((max, stop, idx) => {
      const seq = Number(stop.stop_sequence ?? idx + 1);
      return Number.isFinite(seq) ? Math.max(max, seq) : max;
    }, 0);
    return last + index + 1;
  }

  transferHasCoords(transfer: ShippingTransfer): boolean {
    return (
      typeof transfer.destination_latitude === 'number' &&
      typeof transfer.destination_longitude === 'number'
    );
  }

  transferCanLocate(transfer: ShippingTransfer): boolean {
    return this.transferHasCoords(transfer) || !!transfer.destination_address?.trim();
  }

  onStatusSelect(status: string): void {
    if (!status || !this.shipping()) return;
    const confirmRef = this.dialog.open(ConfirmDialogComponent, {
      width: '420px',
      data: {
        title: 'Cambiar estado',
        message:
          status === 'Cancelado'
            ? '¿Cancelar el viaje? Se sueltan sus órdenes (quedan libres para otro viaje) y el camión y el chofer quedan disponibles. En la nota queda qué órdenes llevaba.'
            : `¿Cambiar el envío a «${status}»?`,
        confirmText: 'Confirmar',
        cancelText: 'Cancelar',
        isDangerous: status === 'Cancelado',
      },
    });
    confirmRef.afterClosed().subscribe((ok) => {
      if (!ok) return;
      this.statusUpdating.set(true);
      this.shippingService.updateStatus(this.shippingId, status).subscribe({
        next: (res) => {
          this.statusUpdating.set(false);
          this.applyShipping(res.shipping);
          this.shippingUpdated.emit(res.shipping);
          this.toastService.notify({
            message: res.message || `Estado: ${status}`,
            type: 'success',
            duration: 4000,
          });
          if (status === 'En Ruta' && this.canPrintSheet()) void this.printSheet();
        },
        error: (err) => {
          this.statusUpdating.set(false);
          this.toastService.notify({
            message: err?.error?.message || 'No se pudo cambiar el estado',
            type: 'error',
            duration: 6000,
          });
        },
      });
    });
  }

  openAddStops(): void {
    const shipping = this.shipping();
    const billingBranchId =
      shipping?.origin_billing_branch_id || shipping?.origin?.billing_branch_id;
    if (!shipping || !billingBranchId) return;
    const assigned = new Set(this.stops().map((s) => s.sales_order_id));
    const ref = this.dialog.open(AddShippingStopsDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        shippingId: shipping.id,
        billingBranchId,
        fiscalConfigurationId: shipping.origin?.fiscal_configuration_id,
        assignedOrderIds: Array.from(assigned),
      },
    });
    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.applyShipping(updated);
        this.shippingUpdated.emit(updated);
      }
    });
  }

  openAddTransfers(): void {
    const shipping = this.shipping();
    const billingBranchId =
      shipping?.origin_billing_branch_id || shipping?.origin?.billing_branch_id;
    if (!shipping || !billingBranchId) return;
    const ref = this.dialog.open(AddShippingTransfersDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        shippingId: shipping.id,
        billingBranchId,
        assignedTransferIds: (shipping.transfers ?? []).map((transfer) => transfer.id),
      },
    });
    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.applyShipping(updated);
        this.shippingUpdated.emit(updated);
      }
    });
  }

  openTransferDetail(transferId: string): void {
    import('../../../inventory/components/transfer-detail-dialog/transfer-detail-dialog.component').then(
      (mod) => {
        this.dialog
          .open(mod.TransferDetailDialogComponent, {
            data: { transferId },
            width: 'min(1100px, 96vw)',
            maxWidth: '96vw',
            maxHeight: '92vh',
          })
          .afterClosed()
          .subscribe((changed) => {
            if (!changed || !this.shippingId) return;
            this.shippingService
              .getShipping(this.shippingId)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (shipping) => {
                  this.applyShipping(shipping);
                  this.shippingUpdated.emit(shipping);
                },
              });
          });
      },
    ).catch(() =>
      // Pasa cuando la pestaña quedó con una versión vieja tras una actualización.
      this.toast('No se pudo abrir la transferencia. Recarga la página (Ctrl+Shift+R) e intenta de nuevo.', 'error'),
    );
  }

  recalculate(): void {
    this.recalculating.set(true);
    this.shippingService.recalculateDistance(this.shippingId).subscribe({
      next: (res) => {
        this.recalculating.set(false);
        this.applyShipping(res.shipping);
        this.shippingUpdated.emit(res.shipping);
        this.toastService.notify({
          message: res.message || 'Distancia recalculada',
          type: 'success',
          duration: 4000,
        });
      },
      error: (err) => {
        this.recalculating.set(false);
        this.toastService.notify({
          message: err?.error?.message || 'No se pudo recalcular la distancia',
          type: 'error',
          duration: 6000,
        });
      },
    });
  }

  isSelectedAddress(stop: ShippingStop, addressId: number): boolean {
    return String(stop.customer_address_id ?? '') === String(addressId);
  }

  selectStopAddress(stop: ShippingStop, addressId: number): void {
    if (!this.isCreado() || this.addressUpdating() || this.isSelectedAddress(stop, addressId)) {
      return;
    }
    this.addressUpdating.set(true);
    this.shippingService.setStopAddress(this.shippingId, stop.sales_order_id, addressId).subscribe({
      next: (res) => {
        this.addressUpdating.set(false);
        this.applyShipping(res.shipping);
        this.shippingUpdated.emit(res.shipping);
      },
      error: (err) => {
        this.addressUpdating.set(false);
        this.toastService.notify({
          message: err?.error?.message || 'No se pudo cambiar la dirección',
          type: 'error',
          duration: 5000,
        });
        this.load();
      },
    });
  }

  private afterGpsFixed(): void {
    this.shippingService.recalculateDistance(this.shippingId).subscribe({
      next: (res) => {
        this.applyShipping(res.shipping);
        this.shippingUpdated.emit(res.shipping);
      },
      error: () => this.load(),
    });
  }

  openEditOrigin(): void {
    const s = this.shipping();
    const fiscalConfigId = s?.origin?.fiscal_configuration_id;
    const branchId = s?.origin?.billing_branch_id || s?.origin_billing_branch_id;
    if (!fiscalConfigId || !branchId) return;
    const ref = this.dialog.open(BranchLocationDialogComponent, {
      width: '960px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        fiscalConfigId,
        branchId,
        branchName: this.originLabel(),
      },
    });
    ref.afterClosed().subscribe((ok) => {
      if (ok) this.afterGpsFixed();
    });
  }

  selectedAddressLine(stop: ShippingStop): string {
    const selected = stop.customer_addresses?.find(
      (item) => String(item.id) === String(stop.customer_address_id ?? ''),
    );
    if (selected) {
      return `${selected.type_label || 'Dirección'} · ${selected.address_summary || 'Sin calle'}`;
    }
    return stop.address_summary || 'Sin dirección';
  }

  openAddressPicker(stop: ShippingStop): void {
    const customerId = stop.customer_id;
    if (customerId == null) {
      this.toastService.notify({
        message: 'Esta parada no tiene cliente asociado',
        type: 'error',
        duration: 4000,
      });
      return;
    }
    const ref = this.dialog.open(StopAddressPickerDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'stop-address-picker-panel',
      data: {
        customerId: String(customerId),
        customerName: stop.customer_name || 'Cliente',
        selectedId: stop.customer_address_id ?? null,
        addresses: stop.customer_addresses ?? [],
        canAssign: this.isCreado(),
      },
    });
    ref.afterClosed().subscribe((result: StopAddressPickerResult | undefined) => {
      if (!result) return;
      if (
        this.isCreado() &&
        typeof result.addressId === 'number' &&
        !this.isSelectedAddress(stop, result.addressId)
      ) {
        this.selectStopAddress(stop, result.addressId);
        return;
      }
      if (result.locationChanged) this.afterGpsFixed();
    });
  }

  /** Abre el detalle de la orden encima del viaje, sin salir de esta vista. */
  async openOrder(stop: ShippingStop): Promise<void> {
    if (!this.allowOpenOrderDetail || !stop.sales_order_id) return;
    // Import dinámico: el detalle de la orden ya carga esta vista (evita dependencia circular).
    const { SalesOrderDetailDialogComponent } = await import(
      '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component'
    );
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: stop.sales_order_id },
    });
  }

  formatDate(value: string | undefined): string {
    const date = this.shippingDate(value);
    if (!date) return value || '—';
    return date.toLocaleDateString('es-MX', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  dateDay(value: string | undefined): string {
    const date = this.shippingDate(value);
    return date ? String(date.getDate()) : '—';
  }

  dateMonth(value: string | undefined): string {
    const date = this.shippingDate(value);
    if (!date) return '';
    return date.toLocaleDateString('es-MX', { month: 'short' }).replace(/\./g, '').trim();
  }

  private shippingDate(value: string | undefined): Date | null {
    if (!value) return null;
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }

  /** Tiempo manejando entre puntos; lo calcula el mapa al trazar la ruta. */
  readonly legMinutes = signal<Record<string, number>>({});

  private minutesLabel(minutes: number): string {
    if (minutes < 60) return `${minutes} min`;
    const rest = minutes % 60;
    return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
  }

  /** «≈ 12 min · 5.3 km» desde el punto anterior. */
  legLabel(pointId: string, distance?: string): string {
    const minutes = this.legMinutes()[pointId];
    return [minutes ? `≈ ${this.minutesLabel(minutes)}` : '', distance ?? ''].filter(Boolean).join(' · ');
  }

  readonly drivingLabel = computed(() => {
    const total = Object.values(this.legMinutes()).reduce((sum, value) => sum + value, 0);
    return total ? `≈ ${this.minutesLabel(total)} manejando` : '';
  });

  distanceLabel(): string {
    const km = this.shipping()?.distance_km;
    return typeof km === 'number' ? `${km.toFixed(1)} km` : '—';
  }

  cargoLabel(): string {
    switch (this.shipping()?.cargo_kind) {
      case 'inventory_transfer':
        return 'Transferencias';
      case 'mixed':
        return 'Órdenes y transferencias';
      default:
        return 'Órdenes';
    }
  }

  pesoKg = '';
  stamping = signal(false);

  // ---------- Km por tramo de la carta porte ----------
  private readonly mapsLoader = inject(GoogleMapsLoaderService);
  /** Un renglón por destino del CFDI: km desde el punto anterior. */
  readonly cartaLegs = signal<CartaLeg[]>([]);
  readonly cartaLegsLoading = signal(false);
  readonly cartaKmTotal = computed(() =>
    Math.round(this.cartaLegs().reduce((sum, leg) => sum + (legKm(leg) ?? 0), 0) * 100) / 100,
  );
  readonly cartaLegsMissing = computed(() => this.cartaLegs().filter((leg) => legKm(leg) == null).length);
  private cartaLegsFor: string | null = null;

  /** Abre la pestaña de carta porte y calcula los km la primera vez. */
  openCarta(): void {
    this.panel.set('carta');
    const current = this.shipping();
    if (current && !this.cartaPorteIsFinal(current) && this.cartaLegsFor !== this.shippingId) {
      void this.loadCartaLegs();
    }
  }

  legKmValid(leg: CartaLeg): boolean {
    return legKm(leg) != null;
  }

  setLegKm(index: number, value: string): void {
    this.cartaLegs.update((legs) =>
      legs.map((leg, i) => (i === index ? { ...leg, km: value, source: 'manual' as const } : leg)),
    );
  }

  /** Km por carretera (Google Directions) de cada tramo; los que no se pueden calcular se piden. */
  async loadCartaLegs(): Promise<void> {
    const id = this.shippingId;
    this.cartaLegsFor = id;
    this.cartaLegsLoading.set(true);
    try {
      const route = await firstValueFrom(this.shippingService.getCartaPorteRoute(id));
      let legs: CartaLeg[] = route.destinations.map((item) => ({
        key: item.key,
        name: item.name,
        address: item.address,
        km: '',
        source: 'missing' as const,
        reason: '',
      }));
      this.cartaLegs.set(legs);
      const points = [route.origin, ...route.destinations];
      let service: any = null;
      try {
        await this.mapsLoader.load();
        const gmaps = (window as any).google?.maps;
        if (typeof gmaps?.DirectionsService === 'function') service = new gmaps.DirectionsService();
      } catch {
        service = null;
      }
      for (let i = 0; i < legs.length; i++) {
        if (this.shippingId !== id) return;
        const from = points[i];
        const to = points[i + 1];
        let km: number | null = null;
        let reason = '';
        if (!hasGps(to)) reason = 'Este destino no tiene ubicación GPS';
        else if (!hasGps(from)) reason = 'El punto anterior no tiene ubicación GPS';
        else if (!service) reason = 'No se pudo abrir Google Maps';
        else {
          km = await roadKm(service, from, to);
          if (km == null) reason = 'Google Maps no encontró ruta por carretera';
        }
        legs = legs.map((leg, n) =>
          n !== i || leg.source === 'manual'
            ? leg
            : { ...leg, km: km != null ? String(km) : '', source: km != null ? ('road' as const) : ('missing' as const), reason },
        );
        this.cartaLegs.set(legs);
      }
    } catch (err) {
      this.cartaLegsFor = null;
      this.toast(this.apiMessage(err, 'No se pudo cargar la ruta de la carta porte'), 'error');
    } finally {
      if (this.shippingId === id) this.cartaLegsLoading.set(false);
    }
  }
  /** Ambiente único de la organización (Configuración › Razones sociales). */
  private readonly stampingEnv = inject(StampingEnvironmentService);
  readonly stampEnvironment = computed(() => this.stampingEnv.environment() ?? 'demo');

  cartaPorteIsFinal(shipping: Shipping): boolean {
    return !!shipping.carta_porte_uuid && shipping.carta_porte_environment !== 'demo';
  }

  stampCartaPorte(): void {
    const peso = Number(this.pesoKg);
    if (!Number.isFinite(peso) || peso <= 0) {
      this.toast('Indica el peso bruto de la carga en kilogramos', 'error');
      return;
    }
    if (this.cartaLegsLoading()) {
      this.toast('Espera a que terminen de calcularse los kilómetros', 'error');
      return;
    }
    const legs = this.cartaLegs();
    const missingKm = legs.filter((leg) => legKm(leg) == null);
    if (!legs.length || missingKm.length) {
      this.toast(
        legs.length
          ? `Captura los km hasta ${missingKm.map((leg) => leg.name).join(', ')}`
          : 'No hay destinos para la carta porte',
        'error',
      );
      return;
    }
    const distances = Object.fromEntries(legs.map((leg) => [leg.key, legKm(leg)!]));
    const environment = this.stampEnvironment();
    this.stamping.set(true);
    this.shippingService.stampCartaPorte(this.shippingId, peso, environment, distances).subscribe({
      next: (res) => {
        this.stamping.set(false);
        this.applyShipping(res.shipping);
        this.shippingUpdated.emit(this.shipping() ?? res.shipping);
        this.toast(
          environment === 'demo' ? 'Carta porte de prueba timbrada' : 'Carta porte timbrada',
          'success',
        );
      },
      error: (err) => {
        this.stamping.set(false);
        this.toast(this.apiMessage(err, 'No se pudo timbrar la carta porte'), 'error');
        this.load();
      },
    });
  }

  // ---------- Carta porte del transportista (unidad externa) ----------
  readonly externalKinds = ['pdf', 'xml'] as const;
  readonly externalBusy = signal(false);
  @ViewChild('externalPdf') private externalPdfInput?: ElementRef<HTMLInputElement>;
  @ViewChild('externalXml') private externalXmlInput?: ElementRef<HTMLInputElement>;

  externalKey(shipping: Shipping, kind: 'pdf' | 'xml'): string | null | undefined {
    return kind === 'pdf' ? shipping.external_carta_porte_pdf : shipping.external_carta_porte_xml;
  }

  pickExternal(kind: 'pdf' | 'xml'): void {
    const input = (kind === 'pdf' ? this.externalPdfInput : this.externalXmlInput)?.nativeElement;
    if (!input) return;
    input.value = '';
    input.click();
  }

  uploadExternal(kind: 'pdf' | 'xml', event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      this.toast('El archivo pasa de 10 MB', 'error');
      return;
    }
    this.externalBusy.set(true);
    this.shippingService.uploadExternalCartaPorte(this.shippingId, { [kind]: file }).subscribe({
      next: (shipping) => {
        this.externalBusy.set(false);
        this.applyShipping(shipping);
        this.shippingUpdated.emit(this.shipping() ?? shipping);
        this.toast(kind === 'pdf' ? 'PDF de la carta porte guardado' : 'XML de la carta porte guardado', 'success');
      },
      error: (err) => {
        this.externalBusy.set(false);
        this.toast(this.apiMessage(err, 'No se pudo subir el archivo'), 'error');
      },
    });
  }

  openExternalCartaPorte(kind: 'pdf' | 'xml'): void {
    this.externalBusy.set(true);
    this.shippingService.externalCartaPorteUrl(this.shippingId, kind).subscribe({
      next: (url) => {
        this.externalBusy.set(false);
        window.open(url, '_blank', 'noopener');
      },
      error: (err) => {
        this.externalBusy.set(false);
        this.toast(this.apiMessage(err, 'No se pudo abrir el archivo'), 'error');
      },
    });
  }

  removeExternalCartaPorte(kind: 'pdf' | 'xml'): void {
    const ref = this.dialog.open(ConfirmDialogComponent, {
      width: '420px',
      data: {
        title: 'Quitar archivo',
        message: `¿Quitar el ${kind.toUpperCase()} de la carta porte del transportista?`,
        confirmText: 'Quitar',
        cancelText: 'Cancelar',
        isDangerous: true,
      },
    });
    ref.afterClosed().subscribe((ok) => {
      if (!ok) return;
      this.externalBusy.set(true);
      this.shippingService.removeExternalCartaPorte(this.shippingId, kind).subscribe({
        next: (shipping) => {
          this.externalBusy.set(false);
          this.applyShipping(shipping);
          this.shippingUpdated.emit(this.shipping() ?? shipping);
        },
        error: (err) => {
          this.externalBusy.set(false);
          this.toast(this.apiMessage(err, 'No se pudo quitar el archivo'), 'error');
        },
      });
    });
  }

  downloadCartaPorte(): void {
    const current = this.shipping();
    if (!current?.id) return;
    this.shippingService.downloadCartaPortePdf(current.id).subscribe({
      next: (blob) => {
        openInvoicePdfViewer(
          this.dialog,
          URL.createObjectURL(blob),
          `Carta porte ${(current.carta_porte_uuid || current.id).slice(0, 8)}`,
        );
      },
      error: (err) => void this.downloadErrorMessage(err).then((detail) =>
        this.toast(detail ? `No se pudo descargar el PDF: ${detail}` : 'No se pudo descargar el PDF', 'error'),
      ),
    });
  }

  /** En descargas el error llega como Blob: se lee para mostrar el motivo real y el código. */
  private async downloadErrorMessage(err: any): Promise<string> {
    let body = err?.error;
    if (body instanceof Blob) {
      try {
        body = JSON.parse(await body.text());
      } catch {
        body = null;
      }
    }
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    const status = err?.status ? ` (${err.status})` : '';
    return message ? `${message}${status}` : status.trim();
  }

  private toast(message: string, type: 'success' | 'error'): void {
    this.toastService.notify({ message, type, duration: 5000 });
  }

  private apiMessage(err: { error?: { message?: string | string[] } }, fallback: string): string {
    const message = err?.error?.message;
    if (Array.isArray(message)) return message.join('. ');
    return message || fallback;
  }

  // ---------- Tarjeta de transferencia en el mapa ----------

  selectTransfer(transferId: string): void {
    this.focusedPointId.set(`transfer:${transferId}`);
    if (this.selectedTransferId() === transferId && this.transferInfo()) return;
    this.selectedTransferId.set(transferId);
    this.transferInfo.set(null);
    this.transferInfoLoading.set(true);
    this.transferService
      .getTransferById(transferId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (transfer) => {
          if (this.selectedTransferId() !== transferId) return;
          this.transferInfo.set(transfer);
          this.transferInfoLoading.set(false);
        },
        error: () => {
          if (this.selectedTransferId() !== transferId) return;
          this.transferInfoLoading.set(false);
        },
      });
  }

  closeTransferCard(): void {
    this.selectedTransferId.set(null);
    this.transferInfo.set(null);
  }

  /** Datos de la parada que ya vienen con el viaje (se ven mientras carga el detalle). */
  selectedTransferStop(): ShippingTransfer | null {
    const id = this.selectedTransferId();
    return (this.shipping()?.transfers ?? []).find((item) => item.id === id) ?? null;
  }

  transferStatus(status: string | null | undefined): string {
    return transferStatusLabel(status);
  }

  /** Recibida (con o sin diferencia) o completada. */
  transferIsReceived(status: string | null | undefined): boolean {
    return status === 'received' || status === 'received_with_difference' || status === 'completed';
  }

  /** Texto corto de recepción para el itinerario y la tarjeta. */
  transferReceptionLabel(status: string | null | undefined): string {
    if (status === 'cancelled') return 'Cancelada';
    if (status === 'received_with_difference') return 'Recibida con diferencia';
    if (this.transferIsReceived(status)) return 'Recibida';
    return 'Por recibir';
  }

  transferReceptionTone(status: string | null | undefined): string {
    if (status === 'received_with_difference') return 'warn';
    if (this.transferIsReceived(status)) return 'success';
    if (status === 'cancelled') return 'muted';
    return 'pending';
  }

  /** Productos de la transferencia: resumen por producto o, si no viene, sus líneas. */
  transferProducts(transfer: InventoryTransfer): Array<{ name: string; sku: string; qty: string; received?: string; short?: boolean }> {
    // Ya recibida: por producto, cuánto se envió y cuánto llegó.
    if (this.transferIsReceived(transfer.status) && transfer.lines?.length) {
      const byProduct = new Map<string, { name: string; sku: string; uom: string; sent: number; received: number }>();
      for (const line of transfer.lines) {
        const key = line.product_id || line.product_name || transfer.product_id || '';
        const row = byProduct.get(key) ?? {
          name: line.product_name || transfer.product_name,
          sku: line.product_sku || transfer.product_sku,
          uom: line.uom_name || transfer.uom_name || '',
          sent: 0,
          received: 0,
        };
        row.sent += Number(line.quantity) || 0;
        row.received += Number(line.quantity_received ?? line.quantity) || 0;
        byProduct.set(key, row);
      }
      return [...byProduct.values()].map((row) => ({
        name: row.name,
        sku: row.sku,
        qty: `${this.formatQty(row.sent)} ${row.uom}`.trim(),
        received: `${this.formatQty(row.received)} ${row.uom}`.trim(),
        short: row.received < row.sent,
      }));
    }
    if (transfer.products?.length) {
      return transfer.products.map((p) => ({
        name: p.product_name,
        sku: p.product_sku,
        qty: `${this.formatQty(p.quantity)} ${p.uom_name || ''}`.trim(),
      }));
    }
    if (transfer.lines?.length) {
      return transfer.lines.map((line) => ({
        name: line.product_name || transfer.product_name,
        sku: line.product_sku || transfer.product_sku,
        qty: `${this.formatQty(line.quantity)} ${line.uom_name || transfer.uom_name || ''}`.trim(),
      }));
    }
    if (!transfer.product_name) return [];
    return [
      {
        name: transfer.product_name,
        sku: transfer.product_sku,
        qty: `${this.formatQty(transfer.total_quantity)} ${transfer.uom_name || ''}`.trim(),
      },
    ];
  }

  private formatQty(value: string | number | null | undefined): string {
    const n = Number(value);
    if (!Number.isFinite(n)) return String(value ?? '');
    return n.toLocaleString('es-MX', { maximumFractionDigits: 3 });
  }

  // ---------- Presentación del encabezado y resumen ----------

  toggleCrewEdit(kind: 'driver' | 'truck'): void {
    this.editingCrew.update((current) => (current === kind ? null : kind));
  }

  /** Valor de la mercancía del viaje: suma de sus órdenes en pesos. */
  goodsTotal(): number {
    return this.stops().reduce((sum, stop) => sum + (Number(stop.order_total) || 0), 0);
  }

  /** Avance de entregas para la barra: entregadas / total y su valor. */
  deliveryProgress(): { delivered: number; total: number; percent: number; deliveredValue: number; note: string } {
    const progress = this.shipping()?.delivery_progress;
    const stops = this.stops();
    const total = progress?.total ?? stops.length;
    const delivered = progress?.delivered ?? 0;
    const deliveredValue = stops
      .filter((stop) => /^Entregada/.test(String(stop.order_status || '')))
      .reduce((sum, stop) => sum + (Number(stop.order_total) || 0), 0);
    const note = [
      progress?.not_delivered ? `${progress.not_delivered} sin entregar` : '',
      progress?.pending_approval ? `${progress.pending_approval} por aprobar` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      delivered,
      total,
      percent: total > 0 ? Math.round((delivered / total) * 100) : 0,
      deliveredValue,
      note,
    };
  }

  /** Paradas totales: entregas + transferencias. */
  stopCount(): number {
    return this.stops().length + (this.shipping()?.transfers?.length ?? 0);
  }

  /** Texto del botón para pasar al siguiente estado. */
  statusActionLabel(status: string): string {
    switch (status) {
      case 'En Ruta':
        return 'Iniciar ruta';
      case 'Completado':
        return 'Marcar completado';
      case 'Cancelado':
        return 'Cancelar viaje';
      case 'Creado':
        return 'Regresar a creado';
      default:
        return status;
    }
  }

  cartaLabel(shipping: Shipping): string {
    if (shipping.is_external_carrier) {
      return shipping.external_carta_porte_pdf || shipping.external_carta_porte_xml ? 'Del transportista' : 'Falta subir';
    }
    if (this.cartaPorteIsFinal(shipping)) return 'Timbrada';
    if (shipping.carta_porte_uuid) return 'Demo';
    if (shipping.driver_carta_porte_ready && shipping.truck_carta_porte_ready) return 'Lista para timbrar';
    return 'Faltan datos';
  }

  cartaTone(shipping: Shipping): 'success' | 'info' | 'warning' {
    if (shipping.is_external_carrier) {
      return shipping.external_carta_porte_pdf || shipping.external_carta_porte_xml ? 'success' : 'warning';
    }
    if (this.cartaPorteIsFinal(shipping)) return 'success';
    if (!shipping.carta_porte_uuid && shipping.driver_carta_porte_ready && shipping.truck_carta_porte_ready) return 'info';
    return 'warning';
  }

  cartaHint(shipping: Shipping): string {
    if (shipping.is_external_carrier) {
      return shipping.external_carta_porte_pdf || shipping.external_carta_porte_xml
        ? 'Ver archivos'
        : 'Subir la del transportista';
    }
    if (this.cartaPorteIsFinal(shipping)) return 'Ver y descargar';
    const missing = [
      shipping.driver_carta_porte_ready ? '' : 'chofer',
      shipping.truck_carta_porte_ready ? '' : 'camión',
    ].filter(Boolean);
    return missing.length ? `Revisar ${missing.join(' y ')}` : 'Generar';
  }

  /** Destino de la transferencia sin repetir "Sucursal". */
  transferTitle(transfer: ShippingTransfer): string {
    const name = (transfer.destination_branch_name || '').trim();
    if (!name) return transfer.destination_warehouse_name || 'Destino sin sucursal';
    return /^sucursal\s/i.test(name) ? name : `Sucursal ${name}`;
  }

  close(): void {
    this.closed.emit();
  }
}

/** Tramo de la carta porte: km desde el punto anterior hasta este destino. */
interface CartaLeg {
  key: string;
  name: string;
  address: string;
  /** Texto del input (se valida al timbrar). */
  km: string;
  source: 'road' | 'manual' | 'missing';
  /** Por qué no se calculó (cuando source es missing). */
  reason: string;
}

function legKm(leg: CartaLeg): number | null {
  const km = Number(leg.km);
  return leg.km !== '' && Number.isFinite(km) && km > 0 ? Math.round(km * 100) / 100 : null;
}

function hasGps(point: CartaPorteRoutePoint): boolean {
  return point.latitude != null && point.longitude != null;
}

/** Km por carretera entre dos puntos (Google Directions); null si no hay ruta. */
function roadKm(service: any, from: CartaPorteRoutePoint, to: CartaPorteRoutePoint): Promise<number | null> {
  return new Promise((resolve) => {
    try {
      service.route(
        {
          origin: { lat: Number(from.latitude), lng: Number(from.longitude) },
          destination: { lat: Number(to.latitude), lng: Number(to.longitude) },
          travelMode: 'DRIVING',
        },
        (result: any, status: string) => {
          const meters = status === 'OK' ? result?.routes?.[0]?.legs?.[0]?.distance?.value : null;
          resolve(typeof meters === 'number' && meters > 0 ? Math.max(0.01, Math.round(meters / 10) / 100) : null);
        },
      );
    } catch {
      resolve(null);
    }
  });
}
