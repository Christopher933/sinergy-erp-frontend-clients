import { Component, computed, input } from '@angular/core';
import {
  PosCashMovement,
  PosDailyShiftDetail,
  PosDailyShiftPartial,
  PosLedgerSegment,
  formatPosMoney,
  formatPosUsd,
  parsePosMoney,
} from '../../models/pos-daily-shift.model';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { OrderTicketButtonComponent } from '../../../../core/components/order-ticket-button/order-ticket-button.component';

const MOVEMENT_TONE: Record<string, string> = {
  opening: 'neutral',
  sale: 'good',
  abono: 'info',
  advance: 'info',
  outflow: 'warn',
  partial: 'bad',
  closing: 'neutral',
};

/**
 * Corte de caja: la cuenta (entró − salidas − parciales = debe haber), los movimientos con
 * saldo corrido, los parciales con sus ventas y, aparte, los abonos a crédito (no suman al corte).
 * Se usa en "Detalle del corte" y en Contabilidad · Caja del día.
 */
@Component({
  selector: 'app-shift-ledger',
  standalone: true,
  imports: [OrderTicketButtonComponent],
  templateUrl: './shift-ledger.component.html',
  styleUrl: './shift-ledger.component.scss',
})
export class ShiftLedgerComponent {
  readonly shift = input.required<PosDailyShiftDetail>();
  /** `full`: resumen + parciales + salidas + abonos + movimientos. `movements`: resumen + movimientos. */
  readonly mode = input<'full' | 'movements'>('full');

  readonly rate = computed(() => {
    const value = Number(this.shift().usd_exchange_rate ?? 0);
    return value > 0 ? value : null;
  });
  readonly balance = computed(() => this.shift().cash_balance ?? null);
  readonly fund = computed(() => ({
    mxn: parsePosMoney(this.shift().opening_cash_mxn),
    usd: parsePosMoney(this.shift().opening_cash_usd),
  }));
  readonly drawer = computed(() => this.shift().cash_drawer ?? null);
  readonly closing = computed(() => this.shift().closing_summary ?? null);
  readonly movements = computed(() => this.shift().movements ?? []);
  readonly partials = computed(() =>
    [...(this.shift().partial_shifts ?? [])].sort(
      (a, b) => Number(a.partial_number ?? 0) - Number(b.partial_number ?? 0),
    ),
  );
  /**
   * Movimientos con el saldo (sin fondo) después de cada uno. Los abonos van aparte:
   * no entran aquí aunque un corte viejo los traiga.
   */
  readonly rows = computed(() => {
    let balance = 0;
    return this.movements()
      .filter((m) => m.kind !== 'abono')
      .map((m) => {
        const count = this.isCount(m);
        const amount = count ? 0 : this.inMxn(m.cash_mxn, m.cash_usd);
        balance += amount;
        return { m, count, amount, balance };
      });
  });
  readonly abonosTotal = computed(
    () =>
      this.shift().abonos_totals?.total_mxn ??
      (this.shift().abonos ?? []).reduce((sum, a) => sum + parsePosMoney(a.total_mxn), 0),
  );

  segment(partialNumber: number | null): PosLedgerSegment | null {
    return this.shift().segments?.find((item) => item.partial_number === partialNumber) ?? null;
  }

  partialNumber(partial: PosDailyShiftPartial, index: number): number {
    return Number(partial.partial_number ?? index + 1);
  }

  money(value: unknown): string {
    return formatPosMoney(value);
  }

  usd(value: unknown): string {
    return formatPosUsd(value);
  }

  /** Pesos y dólares con su moneda: «$1,000.00 MXN + USD 100.00». */
  mixed(mxn: unknown, usd: unknown): string {
    const pesos = `${formatPosMoney(mxn)} MXN`;
    return parsePosMoney(usd) ? `${pesos} + ${formatPosUsd(usd)}` : pesos;
  }

  /** MXN + USD × tipo de cambio. */
  inMxn(mxn: unknown, usd: unknown): number {
    return parsePosMoney(mxn) + parsePosMoney(usd) * (this.rate() ?? 0);
  }

  time(value: string | null | undefined): string {
    const date = parseApiDateTime(value);
    return date
      ? date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true })
      : '—';
  }

  tone(movement: PosCashMovement): string {
    return MOVEMENT_TONE[movement.kind] ?? 'neutral';
  }

  entryLabel(kind: string): string {
    return kind === 'abono' ? 'Abono' : kind === 'advance' ? 'Anticipo' : 'Cobro';
  }

  signed(value: number, currency: 'MXN' | 'USD'): string {
    if (Math.abs(value) < 0.005) {
      return '—';
    }
    const text = currency === 'USD' ? formatPosUsd(Math.abs(value)) : formatPosMoney(Math.abs(value));
    return value < 0 ? `− ${text}` : text;
  }

  /** Apertura y cierre son conteos: no suman ni restan al saldo. */
  isCount(movement: PosCashMovement): boolean {
    return movement.kind === 'opening' || movement.kind === 'closing';
  }

  differenceTone(value: unknown): string {
    const diff = parsePosMoney(value);
    return diff > 0.009 ? 'info' : diff < -0.009 ? 'bad' : 'good';
  }

  differenceLabel(value: unknown): string {
    const diff = parsePosMoney(value);
    if (diff > 0.009) return `Sobrante ${formatPosMoney(diff)}`;
    if (diff < -0.009) return `Faltante ${formatPosMoney(Math.abs(diff))}`;
    return 'Cuadra';
  }
}
