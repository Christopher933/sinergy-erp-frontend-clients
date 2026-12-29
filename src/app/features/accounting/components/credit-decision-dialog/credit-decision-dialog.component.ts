import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CreditHoldOrder } from '../../models/credit-approval.model';
import { CreditApprovalService } from '../../services/credit-approval.service';
import { localDay } from '../../utils/receivables.util';

type Decision = 'order' | 'agreement' | 'reject';

/** Autorizar solo esta orden, con un acuerdo de pago, o no autorizarla. Cierra con el aviso a mostrar. */
@Component({
  selector: 'app-credit-decision-dialog',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credit-decision-dialog.component.html',
  styleUrl: './credit-decision-dialog.component.scss',
})
export class CreditDecisionDialogComponent {
  readonly row = inject<CreditHoldOrder>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CreditDecisionDialogComponent, string>);
  private readonly api = inject(CreditApprovalService);

  readonly today = localDay();
  readonly retry = this.row.status === 'rejected';
  readonly options: Array<{ id: Decision; label: string; hint: string }> = [
    { id: 'order' as const, label: 'Autorizar esta orden', hint: 'La siguiente a crédito se vuelve a revisar.' },
    { id: 'agreement' as const, label: 'Autorizar con acuerdo de pago', hint: 'Cubre las demás órdenes del cliente hasta la fecha y el adeudo pactados.' },
    { id: 'reject' as const, label: 'No autorizar', hint: 'Ventas la cambia a contado o la cancela.' },
  ].filter((option) => !this.retry || option.id === 'order');
  readonly decision = signal<Decision>('order');
  readonly note = signal('');
  readonly date = signal('');
  readonly maxDebt = signal(this.row.debt);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly block = computed(() => {
    if (this.decision() === 'order') return '';
    if (this.decision() === 'reject') return this.note().trim() ? '' : 'Escribe el motivo.';
    if (!this.date() || this.date() < this.today) return 'Elige la fecha en que pagará.';
    if (this.maxDebt() < this.row.debt) return 'El adeudo máximo debe cubrir lo que ya debe con esta orden.';
    return this.note().trim() ? '' : 'Escribe en qué quedaron.';
  });

  save(): void {
    if (this.block() || this.saving()) return;
    const id = this.row.sales_order_id;
    const note = this.note().trim();
    if (this.decision() === 'reject') return this.run(this.api.reject(id, note), () => `${this.row.folio} no se autorizó.`);
    if (this.decision() === 'order') return this.run(this.api.approve(id, { note: note || undefined }), () => `${this.row.folio} autorizada.`);
    this.run(this.api.approve(id, { note, promised_date: this.date(), max_debt: this.maxDebt() }), ({ approved }) =>
      `Acuerdo guardado. ${approved === 1 ? '1 orden autorizada' : `${approved} órdenes autorizadas`}.`,
    );
  }

  close(): void {
    this.ref.close();
  }

  private run<T>(action: Observable<T>, message: (result: T) => string): void {
    this.saving.set(true);
    this.error.set('');
    action.subscribe({
      next: (result) => this.ref.close(message(result)),
      error: (error) => {
        this.saving.set(false);
        this.error.set(resolveHttpErrorMessage(error, 'No se pudo guardar'));
      },
    });
  }
}
