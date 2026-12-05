import { Component, Inject, OnInit, computed, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { TruckService } from '../../../logistics/services/truck.service';
import { ShippingService } from '../../../logistics/services/shipping.service';
import {
  DispatchPayload,
  PlannedShipment,
  WarehouseControlJob,
  WarehouseControlPosition,
} from '../../models/warehouse-control.model';
import { WarehouseControlService } from '../../services/warehouse-control.service';

export interface DispatchDialogData {
  job: WarehouseControlJob;
  shipment: PlannedShipment | null;
  storagePositions: WarehouseControlPosition[];
  storageEnabled: boolean;
  billingBranchId?: string;
}

/** Resultado: `other` = el usuario quiere elegir otro viaje (abre "Agregar a un viaje"). */
export type DispatchDialogResult = 'loaded' | 'stored' | 'other' | undefined;

interface Option {
  id: string;
  label: string;
}

/**
 * Pedido armado: el jefe de almacén decide si sube a la unidad de su envío planeado
 * o lo guarda en una posición de resguardo hasta que salga.
 */
@Component({
  selector: 'app-dispatch-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './dispatch-dialog.component.html',
  styleUrl: './dispatch-dialog.component.scss',
})
export class DispatchDialogComponent implements OnInit {
  readonly X = X;

  readonly trucks = signal<Option[]>([]);
  readonly drivers = signal<Option[]>([]);
  readonly truckId = signal('');
  readonly driverId = signal('');
  readonly positionId = signal('');
  readonly saving = signal<'load' | 'store' | null>(null);
  readonly error = signal<string | null>(null);

  readonly shipment: PlannedShipment | null;
  /** El envío ya existe en logística (la unidad ya está asignada). */
  readonly inLogistics: boolean;
  readonly needsCrew = computed(() => {
    const s = this.shipment;
    return !!s && !this.inLogistics && (!s.truck_id || !s.driver_id);
  });
  readonly canLoad = computed(() => {
    const s = this.shipment;
    if (!s) return false;
    if (this.inLogistics) return s.shipping_status === 'Creado';
    return !!(s.truck_id || this.truckId()) && !!(s.driver_id || this.driverId());
  });
  readonly freeStorage = computed(() =>
    this.data.storagePositions.filter((pos) => !pos.occupied || pos.job?.id === this.data.job.id),
  );

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DispatchDialogData,
    private dialogRef: MatDialogRef<DispatchDialogComponent, DispatchDialogResult>,
    private service: WarehouseControlService,
    private truckService: TruckService,
    private shippingService: ShippingService,
  ) {
    this.shipment = data.shipment;
    this.inLogistics = !!data.shipment?.shipping_id;
    this.dialogRef.addPanelClass('wcm-modal-panel');
  }

  ngOnInit(): void {
    const first = this.freeStorage()[0];
    if (first) this.positionId.set(first.id);
    if (!this.needsCrew()) return;
    this.truckService.getTrucks({ limit: 100, page: 1 }).subscribe({
      next: (res) =>
        this.trucks.set(
          (res.data ?? []).map((t) => ({ id: t.id, label: [t.name, t.placa].filter(Boolean).join(' · ') })),
        ),
      error: () => this.trucks.set([]),
    });
    this.shippingService.getDrivers(this.data.billingBranchId).subscribe({
      next: (list) =>
        this.drivers.set(
          list.map((u) => {
            const user = u as unknown as { id: string | number; first_name?: string; last_name?: string; email?: string };
            return {
              id: String(user.id),
              label: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email || String(user.id),
            };
          }),
        ),
      error: () => this.drivers.set([]),
    });
  }

  shipmentTitle(): string {
    return this.shipment?.name || 'Envío';
  }

  crewLabel(): string {
    const s = this.shipment;
    if (!s) return '';
    return [s.truck_name || 'Sin unidad', s.driver_name || 'Sin chofer'].join(' · ');
  }

  load(): void {
    if (!this.canLoad() || this.saving()) return;
    const payload: DispatchPayload = { action: 'load' };
    if (this.truckId()) payload.truck_id = this.truckId();
    if (this.driverId()) payload.driver_id = this.driverId();
    this.run('load', payload);
  }

  store(): void {
    if (this.saving()) return;
    const payload: DispatchPayload = { action: 'store' };
    if (this.positionId()) payload.position_id = this.positionId();
    this.run('store', payload);
  }

  other(): void {
    this.dialogRef.close('other');
  }

  close(): void {
    this.dialogRef.close();
  }

  private run(kind: 'load' | 'store', payload: DispatchPayload): void {
    this.saving.set(kind);
    this.error.set(null);
    this.service.dispatch(this.data.job.id, payload).subscribe({
      next: () => this.dialogRef.close(kind === 'load' ? 'loaded' : 'stored'),
      error: (err) => {
        this.saving.set(null);
        this.error.set(err?.error?.message || 'No se pudo completar la acción');
      },
    });
  }
}
