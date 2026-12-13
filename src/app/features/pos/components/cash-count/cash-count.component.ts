import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';

export type CashCurrency = 'MXN' | 'USD';

export interface CashCountDenomination {
  currency: CashCurrency;
  denomination: number;
  bill_count: number;
}

export interface CashCountValue {
  mxn: number;
  usd: number;
  denominations: CashCountDenomination[];
}

interface CashGroup {
  label: string;
  values: number[];
}

/** Billetes y monedas de cada moneda; los centavos se escriben a mano. */
const GROUPS: Record<CashCurrency, CashGroup[]> = {
  MXN: [
    { label: 'Billetes', values: [1000, 500, 200, 100, 50, 20] },
    { label: 'Monedas', values: [10, 5, 2, 1] },
  ],
  USD: [{ label: 'Billetes', values: [100, 50, 20, 10, 5, 1] }],
};

/**
 * Contador de efectivo (corte parcial y cierre): pestañas Pesos / Dólares con su total,
 * billetes, monedas y centavos. Cada fila muestra su importe.
 */
@Component({
  selector: 'app-cash-count',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './cash-count.component.html',
  styleUrl: './cash-count.component.scss',
})
export class CashCountComponent {
  /** Texto bajo las pestañas (qué se cuenta). */
  readonly hint = input<string>('');
  readonly countChange = output<CashCountValue>();

  readonly tab = signal<CashCurrency>('MXN');
  readonly counts = signal<Record<string, number>>({});
  readonly cents = signal<Record<CashCurrency, string>>({ MXN: '', USD: '' });

  readonly groups = computed(() => GROUPS[this.tab()]);
  readonly totalMxn = computed(() => this.total('MXN'));
  readonly totalUsd = computed(() => this.total('USD'));

  constructor() {
    effect(() => {
      this.countChange.emit({ mxn: this.totalMxn(), usd: this.totalUsd(), denominations: this.denominations() });
    });
  }

  count(currency: CashCurrency, value: number): number {
    return this.counts()[`${currency}-${value}`] ?? 0;
  }

  setCount(currency: CashCurrency, value: number, raw: unknown): void {
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    this.counts.update((map) => ({ ...map, [`${currency}-${value}`]: n }));
  }

  step(currency: CashCurrency, value: number, delta: number): void {
    this.setCount(currency, value, this.count(currency, value) + delta);
  }

  setCents(currency: CashCurrency, raw: unknown): void {
    this.cents.update((map) => ({ ...map, [currency]: raw == null ? '' : String(raw) }));
  }

  centsValue(currency: CashCurrency): number {
    const n = Number(String(this.cents()[currency] ?? '').trim().replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? round(n) : 0;
  }

  label(currency: CashCurrency, value: number): string {
    return currency === 'USD' ? `USD ${value}` : `$${value.toLocaleString('es-MX')}`;
  }

  money(currency: CashCurrency, value: number): string {
    return currency === 'USD' ? formatPosUsd(value) : formatPosMoney(value);
  }

  private total(currency: CashCurrency): number {
    const pieces = GROUPS[currency]
      .flatMap((group) => group.values)
      .reduce((sum, value) => sum + value * this.count(currency, value), 0);
    return round(pieces + this.centsValue(currency));
  }

  private denominations(): CashCountDenomination[] {
    const rows: CashCountDenomination[] = [];
    for (const currency of ['MXN', 'USD'] as CashCurrency[]) {
      for (const value of GROUPS[currency].flatMap((group) => group.values)) {
        const count = this.count(currency, value);
        if (count > 0) rows.push({ currency, denomination: value, bill_count: count });
      }
      const cents = this.centsValue(currency);
      if (cents > 0) rows.push({ currency, denomination: cents, bill_count: 1 });
    }
    return rows;
  }
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
