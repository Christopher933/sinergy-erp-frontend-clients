import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

export interface PlannerMoveWeekData {
  folio: string;
  customerName: string;
  dayLabel: string;
}

@Component({
  selector: 'app-planner-move-week-dialog',
  standalone: true,
  imports: [MatDialogModule],
  template: `
    <h2>Semana siguiente</h2>
    <p>
      La orden <strong>{{ data.folio }}</strong> de {{ data.customerName }} queda el {{ data.dayLabel }}.
    </p>
    <div class="move-week__actions">
      <button type="button" class="move-week__cancel" (click)="close(false)">Cancelar</button>
      <button type="button" class="page-create-btn" (click)="close(true)">Mover</button>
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
  constructor(
    private readonly dialogRef: MatDialogRef<PlannerMoveWeekDialogComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) readonly data: PlannerMoveWeekData,
  ) {}

  close(confirm: boolean): void {
    this.dialogRef.close(confirm);
  }
}
