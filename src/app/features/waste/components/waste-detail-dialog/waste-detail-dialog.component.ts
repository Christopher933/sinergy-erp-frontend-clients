import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  WASTE_REASON_LABELS,
  WASTE_RESOLUTION,
  WASTE_SOURCE_LABELS,
  WasteRecord,
  WasteResolutionStatus,
  shortDay,
} from '../../models/waste.model';
import { WasteService } from '../../services/waste.service';

/** Detalle de una merma y seguimiento con el proveedor (si viene de una compra). */
@Component({
  selector: 'app-waste-detail-dialog',
  standalone: true,
  imports: [DatePipe, RemoveTrailingZerosPipe],
  templateUrl: './waste-detail-dialog.component.html',
  styleUrl: './waste-detail-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WasteDetailDialogComponent implements OnInit {
  private readonly api = inject(WasteService);
  private readonly toast = inject(ToastService);

  readonly record = input.required<WasteRecord>();
  readonly canUpdate = input(false);
  readonly closed = output<void>();
  readonly updated = output<WasteRecord>();

  readonly reasonLabels = WASTE_REASON_LABELS;
  readonly sourceLabels = WASTE_SOURCE_LABELS;
  readonly resolutionLabels = WASTE_RESOLUTION;
  readonly statuses = Object.entries(WASTE_RESOLUTION).map(([value, meta]) => ({
    value: value as WasteResolutionStatus,
    label: meta.label,
  }));

  readonly status = signal<WasteResolutionStatus>('pending');
  readonly date = signal('');
  readonly notes = signal('');
  readonly saving = signal(false);

  ngOnInit(): void {
    const record = this.record();
    this.status.set(record.resolution_status ?? 'pending');
    this.date.set(record.resolution_date ?? new Date().toISOString().slice(0, 10));
    this.notes.set(record.resolution_notes ?? '');
  }

  dayLabel(value: string | null): string {
    return shortDay(value);
  }

  money(value: number | null): string {
    if (value == null) return '—';
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  }

  save(): void {
    const record = this.record();
    this.saving.set(true);
    this.api
      .updateResolution(record.id, {
        resolution_status: this.status(),
        resolution_date: this.status() === 'pending' ? undefined : this.date() || undefined,
        resolution_notes: this.notes().trim() || null,
      })
      .subscribe({
        next: (row) => {
          this.saving.set(false);
          this.toast.show('Seguimiento actualizado', 'success');
          this.updated.emit(row);
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.show(resolveHttpErrorMessage(err, 'No se pudo actualizar el seguimiento'), 'error');
        },
      });
  }
}
