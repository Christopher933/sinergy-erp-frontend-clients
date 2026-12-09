import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { filter } from 'rxjs/operators';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { UNIT_RETURN_PERMISSIONS } from '../../config/permissions.config';
import {
  DELIVERY_REASON_SHORT,
  DELIVERY_STATUS_LABELS,
  DELIVERY_STATUS_TONES,
  DeliveryShipment,
  DeliveryStop,
  SHIPPING_DELIVERY_EVENT,
  ShippingDeliveryEvent,
  StopDeliveryStatus,
  progressParts,
} from '../../models/delivery.model';
import { DeliveryService } from '../../services/delivery.service';

export interface UnitReturnDialogData {
  shippingId: string;
}

interface LineDraft {
  sales_order_detail_id: string;
  product_name: string;
  uom_name: string | null;
  ordered: number;
  reported_delivered: number | null;
  delivered: number;
  good: number;
  damaged: number;
}

interface StopDraft {
  status: StopDeliveryStatus;
  notes: string;
  lines: LineDraft[];
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Revisión de un envío al regresar el camión: compara lo que vuelve con el pre-reporte
 * del chofer, aprueba cada orden y cierra el envío (inventario / merma / estatus de OV).
 */
@Component({
  selector: 'app-unit-return-dialog',
  standalone: true,
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './unit-return-dialog.component.html',
  styleUrl: './unit-return-dialog.component.scss',
})
export class UnitReturnDialogComponent {
  private readonly api = inject(DeliveryService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef = inject(MatDialogRef<UnitReturnDialogComponent>);
  readonly data = inject<UnitReturnDialogData>(MAT_DIALOG_DATA);

  readonly statusLabels = DELIVERY_STATUS_LABELS;
  readonly statusTones = DELIVERY_STATUS_TONES;
  readonly reasonShort = DELIVERY_REASON_SHORT;
  readonly results: StopDeliveryStatus[] = ['delivered', 'partial', 'not_delivered'];
  readonly canUpdate = computed(() => this.auth.hasPermission(UNIT_RETURN_PERMISSIONS.update));

  readonly shipment = signal<DeliveryShipment | null>(null);
  readonly loading = signal(true);
  readonly busyStopId = signal<string | null>(null);
  readonly closing = signal(false);
  readonly closeNotes = signal('');
  readonly drafts = signal<Record<string, StopDraft>>({});
  readonly warnings = signal<string[]>([]);
  private changed = false;

  readonly isOpen = computed(() => {
    const status = this.shipment()?.status;
    return status === 'Creado' || status === 'En Ruta';
  });
  readonly progress = computed(() => progressParts(this.shipment()?.progress));
  readonly pendingCount = computed(
    () => (this.shipment()?.stops ?? []).filter((s) => !s.approved_status).length,
  );

  constructor() {
    this.load();
    this.realtime
      .on<ShippingDeliveryEvent>(SHIPPING_DELIVERY_EVENT)
      .pipe(
        filter((event) => event?.shipping_id === this.data.shippingId && event.source === 'driver'),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.load(true));
  }

  load(keepDrafts = false): void {
    if (!keepDrafts) this.loading.set(true);
    this.api
      .getReturn(this.data.shippingId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => this.applyShipment(data, keepDrafts),
        error: (err) => {
          this.loading.set(false);
          this.notify(err?.error?.message || 'No se pudo cargar el envío', 'error');
        },
      });
  }

  private applyShipment(data: DeliveryShipment, keepDrafts: boolean): void {
    const current = keepDrafts ? this.drafts() : {};
    const drafts: Record<string, StopDraft> = {};
    for (const stop of data.stops) {
      drafts[stop.id] = (!stop.approved_status && current[stop.id]) || this.buildDraft(stop);
    }
    this.drafts.set(drafts);
    this.shipment.set(data);
    this.loading.set(false);
  }

  /** Propuesta inicial: lo aprobado, o el pre-reporte del chofer (el motivo decide bueno / dañado). */
  private buildDraft(stop: DeliveryStop): StopDraft {
    const status: StopDeliveryStatus = stop.approved_status || stop.delivery_status || 'delivered';
    const damagedByDefault = stop.delivery_reason === 'damaged';
    return {
      status,
      notes: stop.approval_notes ?? '',
      lines: stop.lines.map((line) => {
        if (line.delivered_quantity != null) {
          return {
            sales_order_detail_id: line.sales_order_detail_id,
            product_name: line.product_name,
            uom_name: line.uom_name,
            ordered: line.ordered_quantity,
            reported_delivered: line.reported_delivered_quantity,
            delivered: line.delivered_quantity,
            good: line.returned_good_quantity ?? 0,
            damaged: line.returned_damaged_quantity ?? 0,
          };
        }
        const delivered =
          status === 'not_delivered' ? 0 : line.reported_delivered_quantity ?? line.ordered_quantity;
        const returned = round(line.ordered_quantity - delivered);
        return {
          sales_order_detail_id: line.sales_order_detail_id,
          product_name: line.product_name,
          uom_name: line.uom_name,
          ordered: line.ordered_quantity,
          reported_delivered: line.reported_delivered_quantity,
          delivered,
          good: damagedByDefault ? 0 : returned,
          damaged: damagedByDefault ? returned : 0,
        };
      }),
    };
  }

  draftOf(stopId: string): StopDraft | null {
    return this.drafts()[stopId] ?? null;
  }

  private patchDraft(stopId: string, fn: (draft: StopDraft) => StopDraft): void {
    const draft = this.drafts()[stopId];
    if (!draft) return;
    this.drafts.update((all) => ({ ...all, [stopId]: fn(draft) }));
  }

  setStatus(stop: DeliveryStop, status: StopDeliveryStatus): void {
    this.patchDraft(stop.id, (draft) => ({
      ...draft,
      status,
      lines: draft.lines.map((line) => {
        if (status === 'delivered') return { ...line, delivered: line.ordered, good: 0, damaged: 0 };
        if (status === 'not_delivered') {
          const damaged = stop.delivery_reason === 'damaged';
          return { ...line, delivered: 0, good: damaged ? 0 : line.ordered, damaged: damaged ? line.ordered : 0 };
        }
        return line;
      }),
    }));
  }

  /** Cambia una cantidad y ajusta la otra para que siempre sume lo pedido. */
  setLine(stopId: string, index: number, field: 'delivered' | 'good' | 'damaged', raw: string): void {
    const value = Math.max(0, Number(raw) || 0);
    this.patchDraft(stopId, (draft) => ({
      ...draft,
      lines: draft.lines.map((line, i) => {
        if (i !== index) return line;
        const next = { ...line, [field]: Math.min(value, line.ordered) };
        if (field === 'delivered') {
          const returned = round(line.ordered - next.delivered);
          next.damaged = Math.min(line.damaged, returned);
          next.good = round(returned - next.damaged);
        } else if (field === 'good') {
          next.good = Math.min(next.good, round(line.ordered - line.delivered));
          next.damaged = round(line.ordered - line.delivered - next.good);
        } else {
          next.damaged = Math.min(next.damaged, round(line.ordered - line.delivered));
          next.good = round(line.ordered - line.delivered - next.damaged);
        }
        return next;
      }),
    }));
  }

  setNotes(stopId: string, value: string): void {
    this.patchDraft(stopId, (draft) => ({ ...draft, notes: value }));
  }

  hasDifference(line: LineDraft): boolean {
    return line.reported_delivered != null && Math.abs(line.reported_delivered - line.delivered) > 0.0005;
  }

  approve(stop: DeliveryStop): void {
    const draft = this.drafts()[stop.id];
    if (!draft || !this.canUpdate()) return;
    this.busyStopId.set(stop.id);
    this.api
      .approveStop(this.data.shippingId, stop.id, {
        status: draft.status,
        notes: draft.notes.trim() || null,
        lines:
          draft.status === 'delivered'
            ? undefined
            : draft.lines.map((line) => ({
                sales_order_detail_id: line.sales_order_detail_id,
                delivered_quantity: line.delivered,
                returned_good_quantity: line.good,
                returned_damaged_quantity: line.damaged,
              })),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.busyStopId.set(null);
          this.changed = true;
          this.applyShipment(data, true);
        },
        error: (err) => {
          this.busyStopId.set(null);
          this.notify(err?.error?.message || 'No se pudo aprobar la orden', 'error');
        },
      });
  }

  reopen(stop: DeliveryStop): void {
    if (!this.canUpdate()) return;
    this.busyStopId.set(stop.id);
    this.api
      .reopenStop(this.data.shippingId, stop.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.busyStopId.set(null);
          this.changed = true;
          this.applyShipment(data, true);
        },
        error: (err) => {
          this.busyStopId.set(null);
          this.notify(err?.error?.message || 'No se pudo reabrir la orden', 'error');
        },
      });
  }

  closeShipment(): void {
    if (!this.canUpdate() || this.pendingCount() > 0) return;
    this.closing.set(true);
    this.api
      .closeReturn(this.data.shippingId, this.closeNotes().trim() || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.closing.set(false);
          this.changed = true;
          this.warnings.set(data.warnings ?? []);
          this.applyShipment(data, false);
          this.notify('Envío cerrado. La unidad quedó libre.', 'success');
        },
        error: (err) => {
          this.closing.set(false);
          this.notify(err?.error?.message || 'No se pudo cerrar el envío', 'error');
        },
      });
  }

  dismiss(): void {
    this.dialogRef.close(this.changed ? { updated: true } : undefined);
  }

  private notify(message: string, type: 'success' | 'error'): void {
    this.toast.notify({ message, type, duration: type === 'error' ? 5000 : 3000 });
  }
}
