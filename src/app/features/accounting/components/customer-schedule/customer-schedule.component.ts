import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CalendarClock, LucideAngularModule } from 'lucide-angular';
import { CustomerScheduleState, ScheduleKind } from '../../models/customer-schedule.model';
import { CustomerScheduleService } from '../../services/customer-schedule.service';
import { scheduleLabel } from '../../utils/customer-schedule.util';
import { localDay } from '../../utils/receivables.util';
import {
  CustomerScheduleDialogComponent,
  CustomerScheduleDialogData,
} from '../customer-schedule-dialog/customer-schedule-dialog.component';

/** Renglón con la programación de un cliente y su botón para cambiarla. Sirve en cobranza, remisiones y su perfil. */
@Component({
  selector: 'app-customer-schedule',
  standalone: true,
  imports: [DatePipe, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state(); as current) {
      <span class="sch" [class.is-due]="due()">
        <lucide-icon [img]="Icon" [size]="14" aria-hidden="true" />
        <span>
          {{ title() }}:
          @if (current.schedule; as schedule) {
            <strong>{{ label(schedule.frequency, schedule.next_date) }}</strong>
            · {{ due() ? 'toca desde' : 'siguiente' }} {{ schedule.next_date | date: 'MMM d yy' }}
            @if (schedule.note) { · {{ schedule.note }} }
          } @else {
            sin programar
          }
        </span>
        @if (current.can_edit) {
          <button type="button" (click)="edit(current)">{{ current.schedule ? 'Cambiar' : 'Programar' }}</button>
        }
      </span>
    }
  `,
  styles: `
    .sch {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px 6px;
      color: #64748b;
      font-size: 0.76rem;
    }

    strong {
      color: #0f172a;
      font-weight: 560;
    }

    .is-due {
      color: #92400e;
    }

    button {
      padding: 0;
      border: 0;
      background: transparent;
      color: #4f46e5;
      font: inherit;
      font-weight: 560;
      cursor: pointer;
    }

    button:hover {
      text-decoration: underline;
    }
  `,
})
export class CustomerScheduleComponent {
  readonly customerId = input.required<number>();
  readonly kind = input.required<ScheduleKind>();
  readonly customer = input('');
  /** Cambia para volver a leer (por ejemplo, después de facturar). */
  readonly reloadToken = input<unknown>(null);
  readonly changed = output<void>();

  private readonly api = inject(CustomerScheduleService);
  private readonly dialog = inject(MatDialog);
  readonly Icon = CalendarClock;
  readonly label = scheduleLabel;
  readonly state = signal<CustomerScheduleState | null>(null);
  readonly title = computed(() => (this.kind() === 'statement' ? 'Estado de cuenta' : 'Facturar'));
  readonly due = computed(() => {
    const date = this.state()?.schedule?.next_date;
    return !!date && date <= localDay();
  });

  constructor() {
    effect((onCleanup) => {
      const id = this.customerId();
      const kind = this.kind();
      this.reloadToken();
      untracked(() => {
        // Sin permiso de cobranza no se muestra nada.
        const request = this.api.get(id, kind).subscribe({ next: (state) => this.state.set(state), error: () => this.state.set(null) });
        onCleanup(() => request.unsubscribe());
      });
    });
  }

  edit(state: CustomerScheduleState): void {
    this.dialog
      .open<CustomerScheduleDialogComponent, CustomerScheduleDialogData, CustomerScheduleState>(CustomerScheduleDialogComponent, {
        width: '420px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { customerId: this.customerId(), customer: this.customer(), kind: this.kind(), schedule: state.schedule },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.state.set(saved);
        this.changed.emit();
      });
  }
}
