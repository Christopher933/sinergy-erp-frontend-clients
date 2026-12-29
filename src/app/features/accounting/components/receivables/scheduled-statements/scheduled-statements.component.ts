import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { AuthService } from '../../../../../core/services/auth.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../../core/utils/http-error-message.util';
import { AlertDialogComponent, AlertDialogData } from '../../../../../core/components/alert-dialog/alert-dialog.component';
import { ScheduledCustomer } from '../../../models/customer-schedule.model';
import { CustomerScheduleService } from '../../../services/customer-schedule.service';
import { ReceivablesService } from '../../../services/receivables.service';
import { scheduleLabel } from '../../../utils/customer-schedule.util';

type View = 'due' | 'mine' | 'all';

/** A quién le toca estado de cuenta. Se revisa y se envía desde aquí; nada sale solo. */
@Component({
  selector: 'app-scheduled-statements',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scheduled-statements.component.html',
  styleUrl: './scheduled-statements.component.scss',
})
export class ScheduledStatementsComponent {
  readonly customer = output<number>();

  private readonly api = inject(CustomerScheduleService);
  private readonly receivables = inject(ReceivablesService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly userId = inject(AuthService).user_info?.sub;
  readonly label = scheduleLabel;

  readonly rows = signal<ScheduledCustomer[] | null>(null);
  readonly error = signal('');
  readonly busy = signal('');
  readonly view = signal<View>('due');
  readonly search = signal('');
  readonly dueCount = computed(() => (this.rows() ?? []).filter((row) => row.due).length);
  readonly views = computed<Array<{ id: View; label: string }>>(() => [
    { id: 'due', label: `Tocan hoy${this.dueCount() ? ` (${this.dueCount()})` : ''}` },
    { id: 'mine', label: 'Mis clientes' },
    { id: 'all', label: 'Todos' },
  ]);
  readonly visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    return (this.rows() ?? []).filter(
      (row) =>
        (this.view() === 'all' || (this.view() === 'due' ? row.due : row.agent_id === this.userId)) &&
        (!term || [row.customer, row.rfc, row.agent].some((value) => value?.toLowerCase().includes(term))),
    );
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.api.list('statement').subscribe({
      next: (rows) => this.rows.set(rows),
      error: (error) => this.error.set(resolveHttpErrorMessage(error, 'No se pudo cargar la lista')),
    });
  }

  pdf(row: ScheduledCustomer): void {
    this.run(row, this.receivables.downloadStatement({ customer_id: row.customer_id, scope: 'company', only_pending: true }, 'pdf'), 'No se pudo descargar');
  }

  send(row: ScheduledCustomer): void {
    const data: AlertDialogData = {
      type: 'question',
      title: '¿Enviar estado de cuenta?',
      message: `${row.customer} lo recibe en ${row.email}, con sus documentos pendientes en PDF.`,
      text_accept: 'Enviar',
      text_cancel: 'Cancelar',
    };
    this.dialog
      .open<AlertDialogComponent, AlertDialogData, boolean>(AlertDialogComponent, { width: '440px', data })
      .afterClosed()
      .subscribe((accepted) => accepted && this.run(row, this.api.sendStatement(row.customer_id, row.email!), 'No se pudo enviar', 'Estado de cuenta enviado.'));
  }

  done(row: ScheduledCustomer): void {
    this.run(row, this.api.done(row.customer_id, 'statement'), 'No se pudo marcar', 'Marcado como enviado.');
  }

  private run(row: ScheduledCustomer, action: ReturnType<CustomerScheduleService['done']>, failure: string, success = ''): void {
    this.busy.set(row.party_key);
    action.subscribe({
      next: () => {
        this.busy.set('');
        if (!success) return;
        this.toast.success(success);
        this.load();
      },
      error: (error) => {
        this.busy.set('');
        this.toast.error(resolveHttpErrorMessage(error, failure));
      },
    });
  }
}
