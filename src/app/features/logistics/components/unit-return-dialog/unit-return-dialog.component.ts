import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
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
} from '../../models/delivery.model';
import { DeliveryService } from '../../services/delivery.service';
import { lineStatus, orderStatus, returnedOf, returningProducts } from '../../utils/delivery-lines.util';
import {
  ReturnLineDraft,
  answerLine,
  answered,
  completeLine,
  returnLineDrafts,
} from '../../utils/return-lines.util';
import {
  ReturnLineSheetComponent,
  ReturnLineSheetData,
  ReturnLineSheetResult,
} from '../return-line-sheet/return-line-sheet.component';

export interface UnitReturnDialogData {
  shippingId: string;
}

interface StopDraft {
  /** null = nadie ha dicho cómo se entregó. */
  status: StopDeliveryStatus | null;
  notes: string;
  lines: ReturnLineDraft[];
}

/**
 * Regreso de una unidad. Por orden: Entregada, Parcial o No entregada. Solo si no se entregó completa
 * se pregunta por producto cuánto recibió, por qué y si se le lleva después.
 */
@Component({
  selector: 'app-unit-return-dialog',
  standalone: true,
  imports: [DatePipe, ReturnLineSheetComponent],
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

  /** Dentro del retorno en dos pasos: el encabezado lo pone la ventana. */
  readonly embedded = input(false);
  readonly changed = output<void>();

  readonly statusLabels = DELIVERY_STATUS_LABELS;
  readonly statusTones = DELIVERY_STATUS_TONES;
  readonly results: { value: StopDeliveryStatus; label: string; hint: string }[] = [
    { value: 'delivered', label: 'Entregada', hint: 'Recibió todo' },
    { value: 'partial', label: 'Parcial', hint: 'Faltó algo' },
    { value: 'not_delivered', label: 'No entregada', hint: 'No recibió nada' },
  ];
  readonly amounts: { value: StopDeliveryStatus; label: string }[] = [
    { value: 'delivered', label: 'Completo' },
    { value: 'partial', label: 'Una parte' },
    { value: 'not_delivered', label: 'Nada' },
  ];
  readonly lineStatus = lineStatus;
  readonly returnedOf = returnedOf;
  readonly canUpdate = computed(() => this.auth.hasPermission(UNIT_RETURN_PERMISSIONS.update));

  readonly shipment = signal<DeliveryShipment | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly closeNotes = signal('');
  readonly warnings = signal<string[]>([]);
  private readonly drafts = signal<Record<string, StopDraft>>({});
  /** Orden abierta. En celular, sin orden abierta se ve la lista. */
  readonly selectedId = signal<string | null>(null);
  readonly detailOpen = signal(false);
  /** Producto que se está contestando; `index` null = toda la orden. */
  readonly editing = signal<{ index: number | null; data: ReturnLineSheetData } | null>(null);
  private edited = false;

  readonly isOpen = computed(() => {
    const status = this.shipment()?.status;
    return status === 'Creado' || status === 'En Ruta';
  });
  /** En ruta y sin iniciar: primero se confirma que la unidad llegó. */
  readonly awaitingStart = computed(() => {
    const trip = this.shipment();
    return trip?.status === 'En Ruta' && !trip.return_started_at;
  });
  readonly returning = computed(() => returningProducts(this.shipment()?.stops ?? []));
  readonly unreported = computed(
    () => (this.shipment()?.stops ?? []).filter((s) => !s.delivery_status && !s.approved_status).length,
  );
  readonly pendingCount = computed(() => (this.shipment()?.stops ?? []).filter((s) => !s.approved_status).length);
  readonly stop = computed(() => this.shipment()?.stops.find((s) => s.id === this.selectedId()) ?? null);
  readonly draft = computed(() => this.drafts()[this.selectedId() ?? ''] ?? null);
  readonly editable = computed(() => this.isOpen() && this.canUpdate() && !!this.stop() && !this.stop()!.approved_status);
  /** Lo que faltó se puede llevar en otra entrega (configuración de la organización). */
  readonly asksNext = computed(() => !!this.shipment()?.redelivery_enabled || !!this.stop()?.redelivery_number);

  /** Qué falta contestar de la orden abierta; null = lista para aprobar. */
  readonly missing = computed(() => {
    const draft = this.draft();
    if (!draft?.status) return 'Elige cómo se entregó';
    if (draft.status === 'delivered') return null;
    const returned = draft.lines.filter((line) => returnedOf(line) > 0);
    if (!returned.length) return 'Marca qué producto faltó';
    const pending = returned.filter((line) => !answered(line, this.asksNext())).length;
    if (!pending) return null;
    return pending === 1 ? 'Falta contestar un producto' : `Falta contestar ${pending} productos`;
  });

  constructor() {
    this.load();
    this.realtime
      .on<ShippingDeliveryEvent>(SHIPPING_DELIVERY_EVENT)
      .pipe(
        filter((event) => event?.shipping_id === this.data.shippingId && event.source !== 'operator'),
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
      drafts[stop.id] = (!stop.approved_status && current[stop.id]) || {
        status: stop.approved_status ?? stop.delivery_status,
        notes: stop.approval_notes ?? '',
        lines: returnLineDrafts(stop),
      };
    }
    this.drafts.set(drafts);
    this.shipment.set(data);
    if (!data.stops.some((s) => s.id === this.selectedId())) {
      this.selectedId.set((data.stops.find((s) => !s.approved_status) ?? data.stops[0])?.id ?? null);
    }
    this.loading.set(false);
  }

  // ---------------------------------------------------------------- Orden

  open(stop: DeliveryStop): void {
    this.selectedId.set(stop.id);
    this.detailOpen.set(true);
  }

  setStatus(status: StopDeliveryStatus): void {
    const draft = this.draft();
    if (!draft || !this.editable()) return;
    if (status === 'not_delivered') {
      if (draft.status !== 'not_delivered') {
        this.patch((d) => ({ ...d, status, lines: d.lines.map((line) => ({ ...completeLine(line), delivered: 0 })) }));
      }
      this.askOrder();
      return;
    }
    this.patch((d) => ({
      ...d,
      status,
      lines: status === 'delivered' || d.status === 'not_delivered' ? d.lines.map(completeLine) : d.lines,
    }));
  }

  setNotes(value: string): void {
    this.patch((d) => ({ ...d, notes: value }));
  }

  private patch(fn: (draft: StopDraft) => StopDraft): void {
    const id = this.selectedId();
    const draft = this.draft();
    if (id && draft) this.drafts.update((all) => ({ ...all, [id]: fn(draft) }));
  }

  // ---------------------------------------------------------------- Producto

  choose(index: number, amount: StopDeliveryStatus): void {
    const line = this.draft()?.lines[index];
    if (!line || !this.editable()) return;
    if (amount === 'delivered') {
      this.patch((d) => ({ ...d, lines: d.lines.map((l, i) => (i === index ? completeLine(l) : l)) }));
      return;
    }
    this.editing.set({
      index,
      data: {
        title: line.product_name,
        product: { ordered: line.ordered, uom: line.uom_name },
        partial: amount === 'partial',
        delivered: lineStatus(line) === 'partial' ? line.delivered : null,
        damaged: line.damaged,
        reason: line.reason,
        notes: line.notes,
        action: line.action,
        asksNext: this.asksNext(),
      },
    });
  }

  /** «No entregada»: una sola respuesta para toda la orden; luego se puede cambiar por producto. */
  askOrder(): void {
    const first = this.draft()?.lines[0];
    this.editing.set({
      index: null,
      data: {
        title: 'No se entregó la orden',
        product: null,
        partial: false,
        delivered: 0,
        damaged: 0,
        reason: first?.reason ?? this.stop()?.delivery_reason ?? null,
        notes: first?.notes ?? '',
        action: first?.action ?? null,
        asksNext: this.asksNext(),
      },
    });
  }

  applyAnswer(answer: ReturnLineSheetResult): void {
    const index = this.editing()?.index;
    this.patch((d) => ({
      ...d,
      lines: d.lines.map((line, i) => (index == null || index === i ? answerLine(line, answer) : line)),
    }));
    this.editing.set(null);
  }

  isAnswered(line: ReturnLineDraft): boolean {
    return answered(line, this.asksNext());
  }

  reasonOf(line: ReturnLineDraft): string {
    if (!line.reason) return '';
    return line.reason === 'other' && line.notes ? line.notes : DELIVERY_REASON_SHORT[line.reason];
  }

  // ---------------------------------------------------------------- Guardar

  startReturn(): void {
    if (!this.canUpdate()) return;
    this.run(this.api.startReturn(this.data.shippingId), 'No se pudo iniciar el retorno', (data) =>
      this.applyShipment(data, false),
    );
  }

  approve(): void {
    const stop = this.stop();
    const draft = this.draft();
    if (!stop || !draft?.status || this.missing() || !this.editable()) return;
    const status = draft.status === 'delivered' ? 'delivered' : orderStatus(draft.lines);
    const request = this.api.approveStop(this.data.shippingId, stop.id, {
      status,
      notes: draft.notes.trim() || null,
      lines:
        status === 'delivered'
          ? undefined
          : draft.lines.map((line) => {
              const returned = returnedOf(line);
              return {
                sales_order_detail_id: line.sales_order_detail_id,
                delivered_quantity: line.delivered,
                returned_good_quantity: Math.max(0, Math.round((returned - line.damaged) * 1000) / 1000),
                returned_damaged_quantity: line.damaged,
                ...(returned > 0
                  ? {
                      reason: line.reason,
                      reason_notes: line.notes || null,
                      ...(this.asksNext() ? { pending_action: line.action } : {}),
                    }
                  : {}),
              };
            }),
    });
    this.run(request, 'No se pudo aprobar la orden', (data) => {
      this.applyShipment(data, true);
      const next = data.stops.find((s) => !s.approved_status);
      if (next) this.selectedId.set(next.id);
      else this.detailOpen.set(false);
    });
  }

  reopen(): void {
    const stop = this.stop();
    if (!stop || !this.canUpdate()) return;
    this.run(this.api.reopenStop(this.data.shippingId, stop.id), 'No se pudo reabrir la orden', (data) =>
      this.applyShipment(data, true),
    );
  }

  closeShipment(): void {
    if (!this.canUpdate() || this.pendingCount() > 0) return;
    this.run(
      this.api.closeReturn(this.data.shippingId, this.closeNotes().trim() || null),
      'No se pudo cerrar el envío',
      (data) => {
        this.warnings.set(data.warnings ?? []);
        this.applyShipment(data, false);
        this.notify('Envío cerrado. La unidad quedó libre.', 'success');
      },
    );
  }

  private run(
    request: ReturnType<DeliveryService['getReturn']>,
    failure: string,
    done: (data: DeliveryShipment) => void,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        this.busy.set(false);
        this.edited = true;
        done(data);
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.notify(err?.error?.message || failure, 'error');
      },
    });
  }

  dismiss(): void {
    this.dialogRef.close(this.edited ? { updated: true } : undefined);
  }

  private notify(message: string, type: 'success' | 'error'): void {
    this.toast.notify({ message, type, duration: type === 'error' ? 5000 : 3000 });
  }
}
