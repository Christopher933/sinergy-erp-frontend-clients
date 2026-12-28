import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../../core/utils/http-error-message.util';
import { InventoryLocationFiscal } from '../../../../inventory/models/inventory-location.model';
import { BankAccount } from '../../../models/receivables.model';
import { ReceivablesService } from '../../../services/receivables.service';
import { BANKS, isValidClabe } from '../../../utils/receivables.util';

/** Cuentas de la empresa donde depositan los clientes. Salen al registrar un pago y en el complemento. */
@Component({
  selector: 'app-bank-accounts-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bank-accounts-dialog.component.html',
  styleUrl: './bank-accounts-dialog.component.scss',
})
export class BankAccountsDialogComponent {
  /** `fiscalId`: razón social propuesta. `editId`: abre esa cuenta para pasarla a `fiscalId`. */
  readonly data = inject<{ fiscalOptions: InventoryLocationFiscal[]; fiscalId?: string; editId?: string }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<BankAccountsDialogComponent>);
  private readonly api = inject(ReceivablesService);
  private readonly toast = inject(ToastService);

  readonly banks = BANKS;
  readonly accounts = signal<BankAccount[] | null>(null);
  /** `null`: lista. `''`: cuenta nueva. */
  readonly editing = signal<string | null>(null);
  readonly fiscalId = signal('');
  readonly name = signal('');
  readonly bank = signal('');
  readonly rfc = signal('');
  readonly number = signal('');
  readonly saving = signal(false);
  readonly error = signal('');

  readonly numberError = computed(() => {
    const value = this.number().replace(/\s/g, '');
    if (!value || /^\d{10}$/.test(value)) return '';
    if (value.length === 18) return isValidClabe(value) ? '' : 'La CLABE no es correcta: revisa los dígitos.';
    return `Son 18 dígitos (CLABE) o 10 (cuenta). Llevas ${value.length}.`;
  });
  readonly canSave = computed(
    () =>
      !this.saving() &&
      !!this.fiscalId() &&
      !!this.name().trim() &&
      !!this.bank().trim() &&
      /^[A-ZÑ&]{3}\d{6}[A-Z\d]{3}$/.test(this.rfc().trim().toUpperCase()) &&
      !!this.number().trim() &&
      !this.numberError(),
  );

  constructor() {
    this.load(this.data.editId);
  }

  fiscalName(id: string): string {
    return this.data.fiscalOptions.find((item) => item.id === id)?.razon_social ?? '';
  }

  edit(account: BankAccount | null): void {
    this.error.set('');
    this.editing.set(account?.id ?? '');
    this.fiscalId.set(account?.fiscal_configuration_id ?? (this.data.fiscalId || (this.data.fiscalOptions.length === 1 ? this.data.fiscalOptions[0].id : '')));
    this.name.set(account?.name ?? '');
    this.bank.set(account?.bank_name ?? '');
    this.rfc.set(account?.bank_rfc ?? '');
    this.number.set(account?.account_number ?? '');
  }

  setBank(value: string): void {
    this.bank.set(value);
    const known = BANKS.find((item) => item.name.toLowerCase() === value.trim().toLowerCase());
    if (!known) return;
    this.rfc.set(known.rfc);
    if (!this.name().trim()) this.name.set(known.name);
  }

  save(): void {
    if (!this.canSave()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .saveBankAccount(
        {
          fiscal_configuration_id: this.fiscalId(),
          name: this.name().trim(),
          bank_name: this.bank().trim(),
          bank_rfc: this.rfc().trim().toUpperCase(),
          account_number: this.number().replace(/\s/g, ''),
        },
        this.editing() || undefined,
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.editing.set(null);
          this.toast.success('Cuenta guardada');
          this.load();
        },
        error: (error) => this.fail(error),
      });
  }

  setActive(account: BankAccount, active: boolean): void {
    const { fiscal_configuration_id, name, bank_name, bank_rfc, account_number } = account;
    this.api
      .saveBankAccount({ fiscal_configuration_id, name, bank_name, bank_rfc, account_number, is_active: active }, account.id)
      .subscribe({ next: () => this.load(), error: (error) => this.fail(error) });
  }

  back(): void {
    this.editing.set(null);
    this.error.set('');
  }

  close(): void {
    this.ref.close();
  }

  private load(editId?: string): void {
    this.api.bankAccounts().subscribe({
      next: (rows) => {
        this.accounts.set(rows);
        const move = rows.find((row) => row.id === editId);
        if (move) {
          this.edit(move);
          this.fiscalId.set(this.data.fiscalId || move.fiscal_configuration_id);
        } else if (!rows.length) this.edit(null);
      },
      error: (error) => {
        this.accounts.set([]);
        this.fail(error);
      },
    });
  }

  private fail(error: unknown): void {
    this.saving.set(false);
    this.error.set(resolveHttpErrorMessage(error, 'No se pudo guardar la cuenta'));
  }
}
