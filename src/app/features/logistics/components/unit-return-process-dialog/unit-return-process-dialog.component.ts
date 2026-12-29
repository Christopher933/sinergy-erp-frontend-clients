import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { debounceTime, filter } from 'rxjs/operators';
import { AuthService } from '../../../../core/services/auth.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { DRIVER_RETURN_PERMISSIONS, UNIT_RETURN_PERMISSIONS } from '../../config/permissions.config';
import { SHIPPING_DELIVERY_EVENT, ShippingDeliveryEvent } from '../../models/delivery.model';
import { DriverReturn } from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';
import { DriverReturnDialogComponent } from '../driver-return-dialog/driver-return-dialog.component';
import { UnitReturnDialogComponent } from '../unit-return-dialog/unit-return-dialog.component';

export interface UnitReturnProcessData {
  shippingId: string;
  /** Inicia el retorno al abrir (botón «Iniciar retorno» de la lista). */
  start?: boolean;
}

type ReturnStep = 'goods' | 'cash';

/** Retorno de un envío, de principio a fin: 1. Mercancía, 2. Facturas y efectivo. */
@Component({
  selector: 'app-unit-return-process-dialog',
  standalone: true,
  imports: [DatePipe, DriverReturnDialogComponent, UnitReturnDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './unit-return-process-dialog.component.html',
  styleUrl: './unit-return-process-dialog.component.scss',
})
export class UnitReturnProcessDialogComponent {
  private readonly data = inject<UnitReturnProcessData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<UnitReturnProcessDialogComponent>);
  private readonly api = inject(DeliveryBillingService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  /** Sin permiso de Almacén el paso 1 solo muestra cómo va. */
  readonly canGoods = this.auth.hasPermission(UNIT_RETURN_PERMISSIONS.read);
  private readonly canStart = this.auth.hasPermission(DRIVER_RETURN_PERMISSIONS.update);

  readonly view = signal<DriverReturn | null>(null);
  readonly failed = signal('');
  readonly step = signal<ReturnStep>('cash');

  readonly steps = computed(() => {
    const view = this.view();
    if (!view) return [];
    const total = view.documents.length;
    return [
      {
        key: 'goods' as const,
        label: 'Mercancía',
        done: view.goods_reviewed,
        state: view.goods_reviewed ? 'Revisada' : `${view.goods_done} de ${total} revisadas${this.canGoods ? '' : ' · la revisa Almacén'}`,
        disabled: !this.canGoods,
      },
      {
        key: 'cash' as const,
        label: 'Facturas y efectivo',
        done: !!view.closed_at,
        state: view.closed_at ? 'Recibido en Caja' : `${view.received} de ${total} recibidas`,
        disabled: false,
      },
    ];
  });

  constructor() {
    const { shippingId, start } = this.data;
    const request = start && this.canStart ? this.api.start(shippingId) : this.api.driverReturn(shippingId);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (view) => {
        this.step.set(this.canGoods && !view.goods_reviewed ? 'goods' : 'cash');
        this.view.set(view);
      },
      error: (error) => this.failed.set(resolveHttpErrorMessage(error, 'No se pudo abrir el retorno')),
    });
    inject(RealtimeService)
      .on<ShippingDeliveryEvent>(SHIPPING_DELIVERY_EVENT)
      .pipe(
        filter((event) => event?.shipping_id === shippingId),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.refresh());
  }

  /** Relee el avance. Al terminar la mercancía pasa sola a facturas y efectivo. */
  refresh(advance = false): void {
    this.api
      .driverReturn(this.data.shippingId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (view) => {
          this.view.set(view);
          if (advance && this.step() === 'goods' && view.goods_reviewed && !view.closed_at) this.step.set('cash');
        },
        // Lo ya mostrado sigue sirviendo; el paso abierto avisa sus propios errores.
        error: () => undefined,
      });
  }

  dismiss(): void {
    this.ref.close();
  }
}
