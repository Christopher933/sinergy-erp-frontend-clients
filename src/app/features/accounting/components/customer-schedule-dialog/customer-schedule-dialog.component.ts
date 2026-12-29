import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { map } from 'rxjs';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CustomerSchedule, CustomerScheduleState, ScheduleFrequency, ScheduleKind } from '../../models/customer-schedule.model';
import { CustomerScheduleService } from '../../services/customer-schedule.service';
import { SCHEDULE_FREQUENCIES, scheduleLabel } from '../../utils/customer-schedule.util';
import { localDay } from '../../utils/receivables.util';

export interface CustomerScheduleDialogData {
  customerId: number;
  customer: string;
  kind: ScheduleKind;
  schedule: CustomerSchedule | null;
}

/** Frecuencia y siguiente fecha. Cierra con el estado nuevo si se guardó. */
@Component({
  selector: 'app-customer-schedule-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customer-schedule-dialog.component.html',
  styleUrl: './customer-schedule-dialog.component.scss',
})
export class CustomerScheduleDialogComponent {
  readonly data = inject<CustomerScheduleDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CustomerScheduleDialogComponent, CustomerScheduleState>);
  private readonly api = inject(CustomerScheduleService);

  readonly frequencies = SCHEDULE_FREQUENCIES;
  readonly today = localDay();
  readonly statement = this.data.kind === 'statement';
  readonly frequency = signal<ScheduleFrequency>(this.data.schedule?.frequency ?? 'weekly');
  readonly date = signal(this.data.schedule && this.data.schedule.next_date > this.today ? this.data.schedule.next_date : this.today);
  readonly note = signal(this.data.schedule?.note ?? '');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly preview = computed(() => (this.date() ? scheduleLabel(this.frequency(), this.date()) : ''));
  readonly canSave = computed(() => !this.saving() && !!this.date() && this.date() >= this.today);

  save(): void {
    if (!this.canSave()) return;
    this.run(
      this.api.save(this.data.customerId, this.data.kind, {
        frequency: this.frequency(),
        next_date: this.date(),
        note: this.note().trim() || null,
      }),
    );
  }

  remove(): void {
    this.run(this.api.remove(this.data.customerId, this.data.kind).pipe(map(() => ({ schedule: null, last_done_at: null, can_edit: true }))));
  }

  close(): void {
    this.ref.close();
  }

  private run(action: ReturnType<CustomerScheduleService['get']>): void {
    this.saving.set(true);
    this.error.set('');
    action.subscribe({
      next: (state) => this.ref.close(state),
      error: (error) => {
        this.saving.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo guardar'));
      },
    });
  }
}
