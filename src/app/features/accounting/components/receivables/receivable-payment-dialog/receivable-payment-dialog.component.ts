import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../../core/utils/http-error-message.util';
import { StampingEnvironmentService } from '../../../../settings/services/stamping-environment.service';
import { BankAccount, ReceivablePaymentMethod, StatementRow } from '../../../models/receivables.model';
import { ReceivablesService } from '../../../services/receivables.service';
import { localDay, roundMoney, splitPayment } from '../../../utils/receivables.util';

export interface ReceivablePaymentData {
  customer: string;
  rows: StatementRow[];
}

const ACCOUNT_KEY = 'receivables.bank-account';

/** Un pago para las ventas marcadas: se ve cómo baja el saldo de cada una antes de guardar. */
@Component({
  selector: 'app-receivable-payment-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './receivable-payment-dialog.component.html',
  styleUrl: './receivable-payment-dialog.component.scss',
})
export class ReceivablePaymentDialogComponent {
  readonly data = inject<ReceivablePaymentData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ReceivablePaymentDialogComponent, boolean>);
  private readonly api = inject(ReceivablesService);
  private readonly toast = inject(ToastService);
  private readonly stamping = inject(StampingEnvironmentService);

  readonly environment = this.stamping.environment;
  readonly today = localDay();
  readonly methods: Array<{ id: ReceivablePaymentMethod; label: string }> = [
    { id: 'transfer', label: 'Transferencia' },
    { id: 'cash', label: 'Efectivo' },
    { id: 'check', label: 'Cheque' },
    { id: 'card', label: 'Tarjeta' },
  ];
  readonly pending = roundMoney(this.data.rows.reduce((total, row) => total + (row.balance ?? 0), 0));

  readonly amount = signal(this.pending);
  readonly method = signal<ReceivablePaymentMethod>('transfer');
  readonly date = signal(this.today);
  readonly reference = signal('');
  readonly accounts = signal<BankAccount[]>([]);
  readonly accountId = signal('');
  readonly saving = signal(false);
  readonly error = signal('');

  readonly split = computed(() => splitPayment(this.data.rows, this.amount()));
  readonly left = computed(() => roundMoney(this.pending - (this.amount() || 0)));
  readonly complements = computed(() => this.split().filter((item) => item.paid > 0 && item.row.payment_method === 'PPD').length);
  readonly needsReference = computed(() => this.method() === 'transfer' || this.method() === 'check');
  readonly canSave = computed(
    () =>
      !this.saving() &&
      this.amount() > 0 &&
      this.left() >= 0 &&
      !!this.date() &&
      this.date() <= this.today &&
      (!this.needsReference() || !!this.reference().trim()),
  );

  constructor() {
    if (this.data.rows.some((row) => row.payment_method === 'PPD')) void this.stamping.load();
    const fiscalId = this.data.rows[0].fiscal_configuration_id;
    this.api.bankAccounts().subscribe({
      next: (rows) => {
        const accounts = rows.filter((row) => row.is_active && row.fiscal_configuration_id === fiscalId);
        this.accounts.set(accounts);
        const last = localStorage.getItem(ACCOUNT_KEY);
        this.accountId.set((accounts.find((row) => row.id === last) ?? accounts[0])?.id ?? '');
      },
      error: () => this.accounts.set([]),
    });
  }

  save(): void {
    if (!this.canSave()) return;
    this.saving.set(true);
    this.error.set('');
    const account = this.method() === 'cash' ? '' : this.accountId();
    this.api
      .createPayment({
        order_ids: this.data.rows.map((row) => row.sales_order_id),
        amount: roundMoney(this.amount()),
        payment_method: this.method(),
        payment_date: this.date(),
        reference_number: this.reference().trim() || undefined,
        bank_account_id: account || undefined,
        expected_pending: this.pending,
      })
      .subscribe({
        next: (result) => {
          if (account) localStorage.setItem(ACCOUNT_KEY, account);
          const text = `${result.folio}: pago de $${result.amount.toFixed(2)} registrado.`;
          if (result.failure) this.toast.warning(`${text} Se detuvo en ${result.failure}`, { duration: 15000 });
          else if (result.complement.status === 'failed') {
            this.toast.warning(`${text} Falta el complemento: ${result.complement.message}`, { duration: 15000 });
          } else this.toast.success(result.complement.status === 'stamped' ? `${text} Complemento timbrado.` : text);
          this.ref.close(true);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo registrar el pago'));
        },
      });
  }

  close(): void {
    this.ref.close(false);
  }
}
