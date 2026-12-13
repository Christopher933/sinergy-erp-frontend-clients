import { Component, Inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { PosLedgerEntry, formatPosMixed, formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';
import { CashCountComponent, CashCountValue } from '../cash-count/cash-count.component';

export interface PartialShiftDialogData {
  dailyShiftId: string;
  /** Órdenes / anticipos que entraron desde el parcial anterior. */
  entries?: PosLedgerEntry[];
  /** Tipo de cambio de la tienda (USD → pesos). */
  usdRate?: number | null;
}

export interface PartialShiftDialogResult {
  denominations: Array<{ currency: 'MXN' | 'USD'; denomination: number; bill_count: number }>;
  notes?: string;
}

/** Corte parcial: cuenta lo que se retira (billetes, monedas y centavos) y lo suma en pesos. */
@Component({
  selector: 'app-partial-shift-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, CashCountComponent],
  templateUrl: './partial-shift-dialog.component.html',
  styleUrl: './partial-shift-dialog.component.scss',
})
export class PartialShiftDialogComponent {
  readonly X = X;
  readonly notes = signal('');
  readonly validationError = signal<string | null>(null);
  readonly count = signal<CashCountValue>({ mxn: 0, usd: 0, denominations: [] });

  readonly rate = computed(() => (Number(this.data?.usdRate ?? 0) > 0 ? Number(this.data.usdRate) : null));
  /** Total del retiro en pesos: MXN + USD × tipo de cambio (como el ticket). */
  readonly totalInMxn = computed(
    () => Math.round((this.count().mxn + this.count().usd * (this.rate() ?? 0)) * 100) / 100,
  );
  readonly entries = computed(() => this.data?.entries ?? []);
  readonly entriesTotal = computed(() =>
    this.entries().reduce(
      (acc, e) => ({ mxn: acc.mxn + Number(e.cash_mxn || 0), usd: acc.usd + Number(e.cash_usd || 0) }),
      { mxn: 0, usd: 0 },
    ),
  );

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: PartialShiftDialogData,
    private dialogRef: MatDialogRef<PartialShiftDialogComponent>,
  ) {}

  onCount(value: CashCountValue): void {
    this.count.set(value);
    this.validationError.set(null);
  }

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  usd(value: number): string {
    return formatPosUsd(value);
  }

  mixed(mxn: number, usd: number): string {
    return formatPosMixed(mxn, usd);
  }

  entryKind(entry: PosLedgerEntry): string {
    return entry.kind === 'advance' ? 'Anticipo' : entry.method_label || 'Cobro';
  }

  cancel(): void {
    this.dialogRef.close();
  }

  confirm(): void {
    const denominations = this.count().denominations;
    if (!denominations.length) {
      this.validationError.set('Cuenta al menos un billete o moneda para registrar el retiro.');
      return;
    }
    this.dialogRef.close({
      denominations,
      notes: this.notes().trim() || undefined,
    } satisfies PartialShiftDialogResult);
  }
}
