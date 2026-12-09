import { Component, Inject, OnInit, computed, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { AuthService } from '../../../../core/services/auth.service';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { ShippingService } from '../../../logistics/services/shipping.service';
import { TruckService } from '../../../logistics/services/truck.service';
import { operatorTruckQuery } from '../../../logistics/utils/truck-branch-scope.util';
import { User } from '../../../rbac-tenant-ui/models';
import { PlannerShipmentCard, UpdatePlannerShipmentPayload } from '../../models/planner.model';
import { weekdayName } from '../../utils/planner-week.util';

export interface PlannerShipmentDialogData {
  shipment: PlannerShipmentCard;
  /** Nombre por omisión ("Envío N") cuando no tiene nombre. */
  defaultName: string;
  /** Días de la semana visible (para cambiar el día del envío). */
  weekDays: string[];
}

export type PlannerShipmentDialogResult =
  | { action: 'save'; payload: UpdatePlannerShipmentPayload }
  | { action: 'delete' };

interface Option {
  id: string;
  label: string;
}

@Component({
  selector: 'app-planner-shipment-dialog',
  standalone: true,
  imports: [MatDialogModule, LucideAngularModule],
  templateUrl: './planner-shipment-dialog.component.html',
  styleUrl: './planner-shipment-dialog.component.scss',
})
export class PlannerShipmentDialogComponent implements OnInit {
  readonly X = X;
  readonly shipment: PlannerShipmentCard;
  /** Con envío logístico: no se cambia el día ni se borra. */
  readonly locked: boolean;

  readonly name = signal('');
  readonly day = signal('');
  readonly truckId = signal('');
  readonly driverId = signal('');
  readonly trucks = signal<Option[]>([]);
  readonly drivers = signal<Option[]>([]);
  readonly loadingCatalogs = signal(true);
  readonly confirmDelete = signal(false);

  readonly dayOptions = computed<Option[]>(() => {
    const days = [...this.data.weekDays];
    if (!days.includes(this.shipment.planned_date)) days.unshift(this.shipment.planned_date);
    return days.map((iso) => ({
      id: iso,
      label: `${weekdayName(iso)} ${formatCompactBusinessDate(iso)}`,
    }));
  });

  constructor(
    private readonly dialogRef: MatDialogRef<PlannerShipmentDialogComponent, PlannerShipmentDialogResult>,
    @Inject(MAT_DIALOG_DATA) readonly data: PlannerShipmentDialogData,
    private readonly trucksApi: TruckService,
    private readonly shippingApi: ShippingService,
    private readonly auth: AuthService,
  ) {
    // Mismo formato que el resto de modales del Planificador.
    this.dialogRef.addPanelClass('plm-modal-panel');
    this.shipment = data.shipment;
    // Solo se bloquea cuando el viaje ya inició (Creado se sigue planeando).
    this.locked = !!data.shipment.shipping_status && data.shipment.shipping_status !== 'Creado';
    this.name.set(data.shipment.name ?? '');
    this.day.set(data.shipment.planned_date);
    this.truckId.set(data.shipment.truck_id ?? '');
    this.driverId.set(data.shipment.driver_id ?? '');
  }

  ngOnInit(): void {
    let pending = 2;
    const done = () => {
      pending -= 1;
      if (pending === 0) this.loadingCatalogs.set(false);
    };

    this.trucksApi
      .getTrucks(operatorTruckQuery(this.auth, false, { status: 'active', limit: 100 }))
      .subscribe({
        next: (res) => {
          const options = (res.data ?? []).map((truck) => ({
            id: truck.id,
            label: [truck.name, truck.placa].filter(Boolean).join(' ').trim() || truck.id,
          }));
          this.trucks.set(this.withCurrent(options, this.shipment.truck_id, this.shipment.truck_name));
          done();
        },
        error: () => {
          this.trucks.set(this.withCurrent([], this.shipment.truck_id, this.shipment.truck_name));
          done();
        },
      });

    this.shippingApi.getDrivers(this.shipment.billing_branch_id ?? undefined).subscribe({
      next: (users) => {
        const options = users
          .filter((user) => isActive(user))
          .map((user) => ({
            id: user.id,
            label: [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email,
          }));
        this.drivers.set(this.withCurrent(options, this.shipment.driver_id, this.shipment.driver_name));
        done();
      },
      error: () => {
        this.drivers.set(this.withCurrent([], this.shipment.driver_id, this.shipment.driver_name));
        done();
      },
    });
  }

  onName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onSelect(target: 'day' | 'truck' | 'driver', event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (target === 'day') this.day.set(value);
    else if (target === 'truck') this.truckId.set(value);
    else this.driverId.set(value);
  }

  save(): void {
    // Solo manda lo que cambió.
    const payload: UpdatePlannerShipmentPayload = {};
    const name = this.name().trim() || null;
    if (name !== (this.shipment.name ?? null)) payload.name = name;
    const truck = this.truckId() || null;
    if (truck !== (this.shipment.truck_id ?? null)) payload.truck_id = truck;
    const driver = this.driverId() || null;
    if (driver !== (this.shipment.driver_id ?? null)) payload.driver_id = driver;
    if (!this.locked && this.day() && this.day() !== this.shipment.planned_date) {
      payload.planned_date = this.day();
    }
    this.dialogRef.close({ action: 'save', payload });
  }

  askDelete(): void {
    if (this.locked) return;
    this.confirmDelete.set(true);
  }

  cancelDelete(): void {
    this.confirmDelete.set(false);
  }

  remove(): void {
    if (this.locked) return;
    this.dialogRef.close({ action: 'delete' });
  }

  close(): void {
    this.dialogRef.close();
  }

  /** Conserva la opción actual aunque ya no venga en el catálogo (inactiva u otra sucursal). */
  private withCurrent(options: Option[], id: string | null, label: string | null): Option[] {
    if (!id || options.some((option) => option.id === id)) return options;
    return [{ id, label: label || 'Asignado actualmente' }, ...options];
  }
}

function isActive(user: User): boolean {
  const raw = user.status as unknown;
  let status = '';
  if (typeof raw === 'string') status = raw;
  else if (raw && typeof raw === 'object') {
    const obj = raw as { name?: string; code?: string };
    status = String(obj.name ?? obj.code ?? '');
  }
  const value = status.toLowerCase();
  return !value || value === 'active' || value === 'activo';
}
