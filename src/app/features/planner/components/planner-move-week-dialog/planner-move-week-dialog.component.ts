import { Component, Inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { addDays, dayNumber, formatWeekRange, parseIso, weekdayLabel, weekdayName } from '../../utils/planner-week.util';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

export interface PlannerMoveWeekData {
  folio: string;
  customerName: string;
  weekStart: string;
  initialDate: string;
}

interface MoveDay {
  iso: string;
  label: string;
  day: number;
  month: string;
}

@Component({
  selector: 'app-planner-move-week-dialog',
  standalone: true,
  imports: [MatDialogModule],
  template: `
    <h2>Semana siguiente</h2>
    <p>Elige el día para la orden <strong>{{ data.folio }}</strong> de {{ data.customerName }}.</p>
    <p class="move-week__range">{{ rangeLabel }}</p>
    <div class="move-week__cal" role="grid" aria-label="Días de la semana siguiente">
      @for (day of days; track day.iso) {
        <button
          type="button"
          class="move-week__day"
          role="gridcell"
          [class.is-selected]="day.iso === selected()"
          [attr.aria-pressed]="day.iso === selected()"
          (click)="selected.set(day.iso)"
        >
          <span>{{ day.label }}</span>
          <strong>{{ day.day }}</strong>
          <small>{{ day.month }}</small>
        </button>
      }
    </div>
    <p class="move-week__choice">Queda el {{ choiceLabel() }}.</p>
    <div class="move-week__actions">
      <button type="button" class="move-week__cancel" (click)="close()">Cancelar</button>
      <button type="button" class="page-create-btn" (click)="confirm()">Mover</button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.15rem 1.2rem 1rem;
      color: #111827;
    }

    h2 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
    }

    p {
      margin: 0.55rem 0 0;
      font-size: 0.875rem;
      line-height: 1.45;
      color: #374151;
    }

    .move-week__range {
      margin-top: 0.85rem;
      font-size: 0.75rem;
      font-weight: 600;
      color: #6b7280;
    }

    .move-week__cal {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 0.35rem;
      margin-top: 0.45rem;
    }

    .move-week__day {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.1rem;
      min-width: 0;
      padding: 0.45rem 0.1rem 0.4rem;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #fff;
      color: #111827;
      cursor: pointer;
    }

    .move-week__day span,
    .move-week__day small {
      font-size: 0.62rem;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: #6b7280;
      text-transform: lowercase;
    }

    .move-week__day strong {
      font-size: 0.95rem;
      font-weight: 600;
      line-height: 1.1;
    }

    .move-week__day:hover {
      border-color: #c7d2fe;
      background: #f8fafc;
    }

    .move-week__day.is-selected {
      border-color: #4338ca;
      background: #4338ca;
      color: #fff;
    }

    .move-week__day.is-selected span,
    .move-week__day.is-selected small {
      color: #e0e7ff;
    }

    .move-week__choice {
      margin-top: 0.75rem;
    }

    .move-week__actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.4rem;
      margin-top: 1rem;
    }

    .move-week__cancel {
      height: 32px;
      padding: 0 0.75rem;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #fff;
      color: #374151;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class PlannerMoveWeekDialogComponent {
  readonly days: MoveDay[];
  readonly rangeLabel: string;
  readonly selected = signal('');

  constructor(
    private readonly dialogRef: MatDialogRef<PlannerMoveWeekDialogComponent, string>,
    @Inject(MAT_DIALOG_DATA) readonly data: PlannerMoveWeekData,
  ) {
    const start = data.weekStart;
    this.days = Array.from({ length: 7 }, (_, index) => {
      const iso = addDays(start, index);
      return {
        iso,
        label: weekdayLabel(iso),
        day: dayNumber(iso),
        month: MONTHS[parseIso(iso).getMonth()],
      };
    });
    const initial = this.days.some((day) => day.iso === data.initialDate) ? data.initialDate : start;
    this.selected.set(initial);
    this.rangeLabel = formatWeekRange(start, addDays(start, 6));
  }

  choiceLabel(): string {
    const iso = this.selected();
    return `${weekdayName(iso)} ${formatCompactBusinessDate(iso)}`;
  }

  confirm(): void {
    this.dialogRef.close(this.selected());
  }

  close(): void {
    this.dialogRef.close();
  }
}
