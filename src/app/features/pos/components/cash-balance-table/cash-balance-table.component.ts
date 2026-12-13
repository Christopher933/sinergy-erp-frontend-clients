import { Component, computed, input } from '@angular/core';
import { formatPosMoney, formatPosUsd } from '../../models/pos-daily-shift.model';

/** Datos del corte para la cuenta de caja (pesos y dólares por separado). */
export interface CashBalanceData {
  openingCashMxn: number;
  openingCashUsd: number;
  collectedCashMxn: number;
  collectedCashUsd: number;
  removedMxn: number;
  removedUsd: number;
  outflowMxn?: number;
  outflowUsd?: number;
  usdRate?: number | null;
}

interface Pair {
  mxn: number;
  usd: number;
}

/**
 * La cuenta de la caja en una tabla Pesos | Dólares:
 * fondo (aparte) · entró − retiros − salidas = debe haber (sin fondo) · con fondo.
 * Con `counted`, agrega contado, diferencia y lo que se entrega (contado − fondo).
 */
@Component({
  selector: 'app-cash-balance-table',
  standalone: true,
  templateUrl: './cash-balance-table.component.html',
  styleUrl: './cash-balance-table.component.scss',
})
export class CashBalanceTableComponent {
  readonly data = input.required<CashBalanceData>();
  readonly counted = input<Pair | null>(null);

  readonly rate = computed(() => {
    const value = Number(this.data().usdRate ?? 0);
    return value > 0 ? value : null;
  });
  readonly fund = computed<Pair>(() => ({ mxn: this.data().openingCashMxn, usd: this.data().openingCashUsd }));
  readonly collected = computed<Pair>(() => ({ mxn: this.data().collectedCashMxn, usd: this.data().collectedCashUsd }));
  readonly removed = computed<Pair>(() => ({ mxn: this.data().removedMxn, usd: this.data().removedUsd }));
  readonly outflow = computed<Pair>(() => ({ mxn: this.data().outflowMxn ?? 0, usd: this.data().outflowUsd ?? 0 }));
  readonly hasOutflow = computed(() => this.outflow().mxn > 0 || this.outflow().usd > 0);
  /** Debe haber sin el fondo. */
  readonly balance = computed<Pair>(() => ({
    mxn: round(this.collected().mxn - this.removed().mxn - this.outflow().mxn),
    usd: round(this.collected().usd - this.removed().usd - this.outflow().usd),
  }));
  /** Lo que debe haber físicamente en la caja (con el fondo). */
  readonly expected = computed<Pair>(() => ({
    mxn: round(this.balance().mxn + this.fund().mxn),
    usd: round(this.balance().usd + this.fund().usd),
  }));
  readonly difference = computed<Pair | null>(() => {
    const c = this.counted();
    return c ? { mxn: round(c.mxn - this.expected().mxn), usd: round(c.usd - this.expected().usd) } : null;
  });
  readonly delivered = computed<Pair | null>(() => {
    const c = this.counted();
    return c ? { mxn: round(c.mxn - this.fund().mxn), usd: round(c.usd - this.fund().usd) } : null;
  });

  mxn(value: number): string {
    return formatPosMoney(value);
  }

  usd(value: number): string {
    return formatPosUsd(value);
  }

  /** Pesos + dólares × tipo de cambio. */
  inMxn(pair: Pair | null): string {
    if (!pair) return '—';
    return formatPosMoney(pair.mxn + pair.usd * (this.rate() ?? 0));
  }

  diffLabel(value: number, currency: 'MXN' | 'USD'): string {
    if (Math.abs(value) < 0.005) return 'Cuadra';
    const text = currency === 'USD' ? formatPosUsd(Math.abs(value)) : formatPosMoney(Math.abs(value));
    return `${value > 0 ? 'Sobra' : 'Falta'} ${text}`;
  }

  diffTone(value: number): string {
    return Math.abs(value) < 0.005 ? 'good' : value > 0 ? 'info' : 'bad';
  }
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
