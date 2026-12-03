import { Component, Inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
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
  imports: [MatDialogModule, LucideAngularModule],
  templateUrl: './planner-move-week-dialog.component.html',
  styleUrl: './planner-move-week-dialog.component.scss',
})
export class PlannerMoveWeekDialogComponent {
  readonly X = X;
  readonly days: MoveDay[];
  readonly rangeLabel: string;
  readonly selected = signal('');

  constructor(
    private readonly dialogRef: MatDialogRef<PlannerMoveWeekDialogComponent, string>,
    @Inject(MAT_DIALOG_DATA) readonly data: PlannerMoveWeekData,
  ) {
    // Formato de modal nuevo (header 56px, footer fijo, pantalla completa en celular).
    this.dialogRef.addPanelClass('plm-modal-panel');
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
