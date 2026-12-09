import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { ToastService } from '../../../../core/services/toast.service';
import { SignaturePadComponent } from '../../components/signature-pad/signature-pad.component';
import {
  DELIVERY_REASON_LABELS,
  DELIVERY_REASON_SHORT,
  DELIVERY_STATUS_LABELS,
  DELIVERY_STATUS_TONES,
  DeliveryShipment,
  DeliveryStop,
  DriverShipmentSummary,
  StopDeliveryReason,
  StopDeliveryStatus,
  progressParts,
} from '../../models/delivery.model';
import { DeliveryService } from '../../services/delivery.service';
import { compressImage } from '../../utils/image-compress.util';

interface LineDraft {
  sales_order_detail_id: string;
  product_name: string;
  uom_name: string | null;
  ordered: number;
  delivered: number;
}

/**
 * Portal del chofer (móvil): su envío asignado, las órdenes y el pre-reporte de cada entrega
 * (entregada / parcial / no entregada) con foto y/o firma. Lo aprueba un operador en Retorno de unidad.
 */
@Component({
  selector: 'app-driver-portal',
  standalone: true,
  imports: [PageHeaderComponent, SignaturePadComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './driver-portal.component.html',
  styleUrl: './driver-portal.component.scss',
})
export class DriverPortalComponent {
  private readonly api = inject(DeliveryService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly signaturePad = viewChild(SignaturePadComponent);

  readonly statusLabels = DELIVERY_STATUS_LABELS;
  readonly statusTones = DELIVERY_STATUS_TONES;
  readonly reasonLabels = DELIVERY_REASON_LABELS;
  readonly reasonShort = DELIVERY_REASON_SHORT;
  readonly reasons: StopDeliveryReason[] = ['customer_rejected_good', 'damaged', 'other'];
  readonly results: StopDeliveryStatus[] = ['delivered', 'partial', 'not_delivered'];

  readonly loading = signal(true);
  readonly shipments = signal<DriverShipmentSummary[]>([]);
  readonly shipment = signal<DeliveryShipment | null>(null);
  readonly selectedStopId = signal<string | null>(null);

  // ---- Formulario de la parada abierta ----
  readonly result = signal<StopDeliveryStatus | null>(null);
  readonly reason = signal<StopDeliveryReason | null>(null);
  readonly notes = signal('');
  readonly lines = signal<LineDraft[]>([]);
  readonly photo = signal<Blob | null>(null);
  readonly photoPreview = signal<string | null>(null);
  readonly saving = signal(false);

  readonly progress = computed(() => progressParts(this.shipment()?.progress));
  readonly selectedStop = computed<DeliveryStop | null>(
    () => this.shipment()?.stops.find((s) => s.id === this.selectedStopId()) ?? null,
  );
  readonly needsReason = computed(() => !!this.result() && this.result() !== 'delivered');
  readonly canSubmit = computed(() => {
    if (!this.result() || this.saving()) return false;
    if (this.needsReason() && !this.reason()) return false;
    if (this.reason() === 'other' && !this.notes().trim()) return false;
    return true;
  });

  constructor() {
    this.loadShipments();
  }

  loadShipments(): void {
    this.loading.set(true);
    this.api
      .getMyShipments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.shipments.set(list);
          const current = this.shipment()?.id;
          const pick = list.find((s) => s.id === current) ?? list[0];
          if (pick) this.openShipment(pick.id);
          else {
            this.shipment.set(null);
            this.loading.set(false);
          }
        },
        error: (err) => {
          this.loading.set(false);
          this.notify(err?.error?.message || 'No se pudo cargar tus envíos', 'error');
        },
      });
  }

  openShipment(id: string): void {
    this.loading.set(true);
    this.api
      .getMyShipment(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.shipment.set(data);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.notify(err?.error?.message || 'No se pudo cargar el envío', 'error');
        },
      });
  }

  progressOf(summary: DriverShipmentSummary): string {
    return progressParts(summary.progress).label;
  }

  stopStatus(stop: DeliveryStop): StopDeliveryStatus | null {
    return stop.approved_status || stop.delivery_status;
  }

  mapUrl(stop: DeliveryStop): string | null {
    if (stop.latitude != null && stop.longitude != null) {
      return `https://www.google.com/maps/dir/?api=1&destination=${stop.latitude},${stop.longitude}`;
    }
    if (stop.address_summary) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.address_summary)}`;
    }
    return null;
  }

  // ---------- Formulario ----------
  openStop(stop: DeliveryStop): void {
    if (stop.approved_status) return;
    this.selectedStopId.set(stop.id);
    this.result.set(stop.delivery_status);
    this.reason.set(stop.delivery_reason);
    this.notes.set(stop.delivery_notes ?? '');
    this.lines.set(
      stop.lines.map((line) => ({
        sales_order_detail_id: line.sales_order_detail_id,
        product_name: line.product_name,
        uom_name: line.uom_name,
        ordered: line.ordered_quantity,
        delivered: line.reported_delivered_quantity ?? line.ordered_quantity,
      })),
    );
    this.clearPhoto();
  }

  closeStop(): void {
    this.selectedStopId.set(null);
    this.clearPhoto();
  }

  setResult(value: StopDeliveryStatus): void {
    this.result.set(value);
    if (value === 'delivered') this.reason.set(null);
  }

  setLineDelivered(index: number, raw: string): void {
    const value = Number(raw);
    this.lines.update((list) =>
      list.map((line, i) =>
        i === index
          ? { ...line, delivered: Number.isFinite(value) ? Math.min(Math.max(0, value), line.ordered) : line.delivered }
          : line,
      ),
    );
  }

  returnedOf(line: LineDraft): number {
    return Math.round((line.ordered - line.delivered) * 1000) / 1000;
  }

  async onPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const blob = await compressImage(file);
    this.clearPhoto();
    this.photo.set(blob);
    this.photoPreview.set(URL.createObjectURL(blob));
  }

  clearPhoto(): void {
    const url = this.photoPreview();
    if (url) URL.revokeObjectURL(url);
    this.photo.set(null);
    this.photoPreview.set(null);
  }

  async submit(): Promise<void> {
    const shipment = this.shipment();
    const stop = this.selectedStop();
    const result = this.result();
    if (!shipment || !stop || !result || !this.canSubmit()) return;
    const signature = (await this.signaturePad()?.toBlob()) ?? null;
    const photo = this.photo();
    if (!photo && !signature && !stop.delivery_photo_url && !stop.delivery_signature_url) {
      this.notify('Agrega una foto o la firma del cliente', 'error');
      return;
    }
    this.saving.set(true);
    this.api
      .reportStop(
        shipment.id,
        stop.id,
        {
          status: result,
          reason: this.needsReason() ? this.reason() : null,
          notes: this.notes().trim() || null,
          lines:
            result === 'partial'
              ? this.lines().map((line) => ({
                  sales_order_detail_id: line.sales_order_detail_id,
                  delivered_quantity: line.delivered,
                }))
              : undefined,
        },
        photo,
        signature,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.saving.set(false);
          this.shipment.set(data);
          this.closeStop();
          this.notify('Entrega reportada. Queda pendiente de aprobación.', 'success');
        },
        error: (err) => {
          this.saving.set(false);
          this.notify(err?.error?.message || 'No se pudo guardar el reporte', 'error');
        },
      });
  }

  private notify(message: string, type: 'success' | 'error'): void {
    this.toast.notify({ message, type, duration: type === 'error' ? 5000 : 3000 });
  }
}
