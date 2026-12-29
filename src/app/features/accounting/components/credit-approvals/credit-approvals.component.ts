import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { AlertDialogComponent, AlertDialogData } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { ACCOUNTING_PERMISSIONS } from '../../config/permissions.config';
import { CreditAgreement, CreditApprovals, CreditHoldOrder, CreditHoldReason } from '../../models/credit-approval.model';
import { CreditApprovalService } from '../../services/credit-approval.service';
import { CustomerProfilePromptService } from '../../services/customer-profile-prompt.service';
import { CreditDecisionDialogComponent } from '../credit-decision-dialog/credit-decision-dialog.component';

type View = 'pending' | 'decided' | 'agreements';

/** Órdenes a crédito detenidas por saldo vencido o límite, lo ya decidido y los acuerdos vigentes. */
@Component({
  selector: 'app-credit-approvals',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './credit-approvals.component.html',
  styleUrl: './credit-approvals.component.scss',
})
export class CreditApprovalsComponent {
  /** Pendientes, para el contador de la pestaña. */
  readonly pending = output<number>();

  private readonly api = inject(CreditApprovalService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly profile = inject(CustomerProfilePromptService);
  readonly canApprove = inject(AuthService).hasPermission(ACCOUNTING_PERMISSIONS.approveCredit);

  readonly data = signal<CreditApprovals | null>(null);
  readonly error = signal('');
  readonly view = signal<View>('pending');
  readonly search = signal('');
  readonly waiting = computed(() => (this.data()?.orders ?? []).filter((row) => row.status === 'pending'));
  readonly views = computed<Array<{ id: View; label: string }>>(() => [
    { id: 'pending', label: `Por autorizar${this.waiting().length ? ` (${this.waiting().length})` : ''}` },
    { id: 'decided', label: 'Decididas' },
    { id: 'agreements', label: 'Acuerdos vigentes' },
  ]);
  readonly orders = computed(() => {
    const term = this.search().trim().toLowerCase();
    return (this.data()?.orders ?? []).filter(
      (row) =>
        (this.view() === 'pending') === (row.status === 'pending') &&
        (!term || [row.folio, row.customer, row.branch, row.seller].some((value) => value?.toLowerCase().includes(term))),
    );
  });
  readonly agreements = computed(() => {
    const term = this.search().trim().toLowerCase();
    return (this.data()?.agreements ?? []).filter((row) => !term || row.customer.toLowerCase().includes(term));
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.api.list().subscribe({
      next: (data) => {
        this.data.set(data);
        this.pending.emit(this.waiting().length);
      },
      error: (error) => this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar las órdenes')),
    });
  }

  reason(reason: CreditHoldReason): string {
    return { overdue: 'Saldo vencido', limit: 'Pasa el límite', no_credit: 'Sin crédito activo', unchecked: 'Por revisar' }[reason];
  }

  decide(row: CreditHoldOrder): void {
    this.dialog
      .open<CreditDecisionDialogComponent, CreditHoldOrder, string>(CreditDecisionDialogComponent, {
        width: '460px',
        maxWidth: '95vw',
        autoFocus: false,
        data: row,
      })
      .afterClosed()
      .subscribe((message) => {
        if (!message) return;
        this.toast.success(message);
        this.load();
      });
  }

  cancelAgreement(row: CreditAgreement): void {
    const data: AlertDialogData = {
      type: 'warning',
      title: '¿Terminar el acuerdo?',
      message: `Las próximas órdenes a crédito de ${row.customer} volverán a pedir autorización. Las ya autorizadas siguen igual.`,
      text_accept: 'Terminar acuerdo',
      text_cancel: 'Volver',
    };
    this.dialog
      .open<AlertDialogComponent, AlertDialogData, boolean>(AlertDialogComponent, { width: '440px', data })
      .afterClosed()
      .subscribe((accepted) => {
        if (!accepted) return;
        this.api.cancelAgreement(row.id).subscribe({
          next: () => this.load(),
          error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo terminar el acuerdo')),
        });
      });
  }

  openOrder(row: CreditHoldOrder): void {
    this.dialog
      .open(SalesOrderDetailDialogComponent, { ...ORDER_DETAIL_DIALOG_OPTIONS, data: { orderId: row.sales_order_id } })
      .afterClosed()
      .subscribe(() => this.load());
  }
}
