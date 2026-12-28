import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { CircleAlert, CircleCheck, CircleHelp, LucideAngularModule, Trash2, TriangleAlert } from 'lucide-angular';

export interface AlertDialogData {
  message: string;
  /** `danger`, `question`, `warning` y `success_confirm` preguntan (dos botones); los demás solo avisan. */
  type: 'danger' | 'question' | 'warning' | 'message' | 'success' | 'success_confirm' | 'error';
  title?: string;
  text_accept?: string;
  text_cancel?: string;
}

const VIEW = {
  danger: { icon: Trash2, tone: 'danger', title: '¿Eliminar?' },
  question: { icon: CircleHelp, tone: 'info', title: 'Confirma para continuar' },
  warning: { icon: TriangleAlert, tone: 'warning', title: 'Confirma para continuar' },
  message: { icon: TriangleAlert, tone: 'warning', title: 'Aviso' },
  success: { icon: CircleCheck, tone: 'success', title: 'Listo' },
  success_confirm: { icon: CircleCheck, tone: 'success', title: 'Listo' },
  error: { icon: CircleAlert, tone: 'danger', title: 'No se pudo completar' },
} as const;

/** Aviso o confirmación corta. Cierra con `true` solo si se acepta. */
@Component({
  selector: 'app-alert-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './alert-dialog.component.html',
  styleUrl: './alert-dialog.component.scss',
})
export class AlertDialogComponent {
  private readonly ref = inject<MatDialogRef<AlertDialogComponent, boolean>>(MatDialogRef);
  readonly data = inject<AlertDialogData>(MAT_DIALOG_DATA);
  readonly view = VIEW[this.data.type] ?? VIEW.message;
  readonly asks = ['danger', 'question', 'warning', 'success_confirm'].includes(this.data.type);

  close(accepted: boolean): void {
    this.ref.close(accepted);
  }
}
