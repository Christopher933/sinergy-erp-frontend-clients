import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { FileUp, LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { EXPENSE_KINDS } from '../../config/labels.config';
import type { ExpenseChoice, ExpensePreview, LedgerAccount } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney } from '../../utils/ledger-format.util';

const MAX_FILES = 60;
const MAX_SIZE = 1024 * 1024;

type Row = ExpenseChoice & { cfdi: NonNullable<ExpensePreview['cfdi']>; is_vendor: boolean };

/** Registra gastos y deja una póliza en borrador por cada factura. Parte de las que llegaron del SAT o de XML subidos a mano. */
@Component({
  selector: 'app-expenses-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expenses-dialog.component.html',
  styleUrl: './expenses-dialog.component.scss',
})
export class ExpensesDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly toast = inject(ToastService);
  readonly ref = inject(MatDialogRef<ExpensesDialogComponent, boolean>);
  readonly data = inject<{ context: LedgerContextService; uuids?: string[] }>(MAT_DIALOG_DATA);

  readonly icons = { FileUp, X };
  readonly fromSat = !!this.data.uuids?.length;
  readonly kinds = EXPENSE_KINDS;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly rows = signal<Row[]>([]);
  readonly rejected = signal<Array<{ file: string; error: string }>>([]);
  readonly dragging = signal(false);
  readonly busy = signal(false);
  private readonly files = signal<File[]>([]);

  /** Primero los gastos; las demás cuentas quedan al final por si es un activo o un costo. */
  readonly accountGroups = computed(() => {
    const accounts = this.data.context.postable().filter((account) => !account.party_type);
    const pick = (match: (account: LedgerAccount) => boolean) => accounts.filter(match);
    return [
      { label: 'Gastos', accounts: pick((account) => account.type === 'expense') },
      { label: 'Costos', accounts: pick((account) => account.type === 'cost') },
      { label: 'Activo', accounts: pick((account) => account.type === 'asset') },
    ].filter((group) => group.accounts.length);
  });
  readonly missing = computed(() => this.rows().filter((row) => !row.account_id || !row.paid_on).length);
  readonly total = computed(() => this.rows().reduce((sum, row) => sum + row.cfdi.total, 0));

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
    if (this.fromSat) this.readReceived(this.data.uuids!);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.read(Array.from(event.dataTransfer?.files ?? []));
  }

  choose(input: HTMLInputElement): void {
    this.read(Array.from(input.files ?? []));
    // Permite volver a elegir el mismo archivo.
    input.value = '';
  }

  set<K extends keyof ExpenseChoice>(uuid: string, field: K, value: ExpenseChoice[K]): void {
    this.rows.update((rows) =>
      rows.map((row) =>
        // La cuenta se copia a las demás facturas del mismo proveedor que aún no tienen.
        row.uuid === uuid || (field === 'account_id' && !row.account_id && row.cfdi.rfc === this.rfcOf(uuid))
          ? { ...row, [field]: value }
          : row,
      ),
    );
  }

  remove(uuid: string): void {
    this.rows.update((rows) => rows.filter((row) => row.uuid !== uuid));
  }

  save(): void {
    const rows = this.rows();
    if (this.busy() || !rows.length || this.missing()) return;
    this.busy.set(true);
    const items = rows.map(({ uuid, account_id, paid_with, paid_on, operation }) => ({
      uuid,
      account_id,
      paid_with,
      paid_on,
      operation,
    }));
    const fiscalId = this.data.context.fiscalId();
    const request = this.fromSat
      ? this.api.saveReceived(fiscalId, items)
      : this.api.saveExpenses(fiscalId, this.files(), items);
    request.subscribe({
      next: ({ entries }) => {
        this.toast.success(`${entries} ${entries === 1 ? 'gasto quedó' : 'gastos quedaron'} en borrador`);
        this.ref.close(true);
      },
      error: (error) => {
        this.busy.set(false);
        this.data.context.showError(error, 'No se pudieron guardar los gastos');
      },
    });
  }

  private rfcOf(uuid: string): string | undefined {
    return this.rows().find((row) => row.uuid === uuid)?.cfdi.rfc;
  }

  private readReceived(uuids: string[]): void {
    this.busy.set(true);
    this.api.previewReceived(this.data.context.fiscalId(), uuids).subscribe({
      next: (items) => {
        this.busy.set(false);
        this.add(items);
      },
      error: (error) => {
        this.data.context.showError(error, 'No se pudieron leer las facturas');
        this.ref.close(false);
      },
    });
  }

  private add(items: ExpensePreview[], wrong: Array<{ file: string; error: string }> = []): void {
    const current = new Set(this.rows().map((row) => row.uuid));
    const added = items.filter((item) => item.cfdi && !item.error && !current.has(item.cfdi.uuid));
    this.rejected.set([
      ...wrong,
      ...items
        .filter((item) => item.error)
        .map((item) => ({ file: item.cfdi ? `${item.cfdi.name} ${item.cfdi.folio}` : item.file, error: item.error! })),
    ]);
    this.rows.update((rows) => [
      ...rows,
      ...added.map((item) => ({
        uuid: item.cfdi!.uuid,
        account_id: item.account_id ?? '',
        paid_with: 'bank' as const,
        // PPD se paga después: la fecha sale de su complemento de pago o la pone quien captura.
        paid_on: item.paid_on ?? (item.cfdi!.payment_method === 'PPD' ? '' : item.cfdi!.date),
        operation: item.cfdi!.tax_detail.operation,
        cfdi: item.cfdi!,
        is_vendor: item.is_vendor,
      })),
    ]);
  }

  private read(chosen: File[]): void {
    if (this.busy() || !chosen.length) return;
    const valid = chosen.filter((file) => /\.xml$/i.test(file.name) && file.size <= MAX_SIZE);
    const wrong = chosen
      .filter((file) => !valid.includes(file))
      .map((file) => ({ file: file.name, error: /\.xml$/i.test(file.name) ? 'Pesa más de 1 MB' : 'No es un XML' }));
    const files = [...this.files(), ...valid];
    if (files.length > MAX_FILES) {
      this.toast.warning(`Sube hasta ${MAX_FILES} facturas a la vez`);
      return;
    }
    if (!valid.length) {
      this.rejected.set(wrong);
      return;
    }
    this.busy.set(true);
    this.api.previewExpenses(this.data.context.fiscalId(), valid).subscribe({
      next: (items) => {
        this.busy.set(false);
        this.files.set(files);
        this.add(items, wrong);
      },
      error: (error) => {
        this.busy.set(false);
        this.data.context.showError(error, 'No se pudieron leer las facturas');
      },
    });
  }
}
