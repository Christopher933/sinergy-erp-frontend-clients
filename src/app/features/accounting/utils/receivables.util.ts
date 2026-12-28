import { AgingAmounts, AgingRow, ReceivableStatus, StatementRow } from '../models/receivables.model';

export type AgingSort = 'name' | 'overdue' | 'upcoming' | 'total';

const METHOD_LABELS: Record<string, string> = {
  transfer: 'Transferencia',
  cash: 'Efectivo',
  check: 'Cheque',
  card: 'Tarjeta',
  mixed: 'Mixto',
};

export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function paymentMethodLabel(method: string | null): string {
  return method ? METHOD_LABELS[method] ?? method : '';
}

/** Fecha local como `YYYY-MM-DD`, con días de diferencia. */
export function localDay(offset = 0, base = new Date()): string {
  const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
}

export type PaymentPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'last-month' | 'range';

export function periodRange(period: Exclude<PaymentPeriod, 'range'>, now = new Date()): { from: string; to: string } {
  const today = localDay(0, now);
  if (period === 'today') return { from: today, to: today };
  if (period === 'yesterday') return { from: localDay(-1, now), to: localDay(-1, now) };
  if (period === 'week') return { from: localDay(-((now.getDay() + 6) % 7), now), to: today };
  if (period === 'last-month') {
    const last = localDay(-now.getDate(), now);
    return { from: `${last.slice(0, 8)}01`, to: last };
  }
  return { from: `${today.slice(0, 8)}01`, to: today };
}

export function sortAging(rows: AgingRow[], sort: AgingSort, descending: boolean): AgingRow[] {
  const direction = descending ? -1 : 1;
  return [...rows].sort((a, b) => {
    const order = sort === 'name' ? a.name.localeCompare(b.name, 'es') : a[sort] - b[sort];
    return order * direction || a.name.localeCompare(b.name, 'es');
  });
}

/** Con «Vencidos» o «Por vencer» solo cuentan esos clientes y esos montos. */
export function filterAging(rows: AgingRow[], status: ReceivableStatus): AgingRow[] {
  if (status === 'all') return rows;
  return rows.filter((row) => row[status] > 0.009);
}

export function sumAging(rows: AgingAmounts[]): AgingAmounts {
  const add = (pick: (row: AgingAmounts) => number) => roundMoney(rows.reduce((total, row) => total + pick(row), 0));
  return {
    overdue: add((row) => row.overdue),
    overdue_buckets: [0, 1, 2, 3].map((index) => add((row) => row.overdue_buckets[index])),
    upcoming: add((row) => row.upcoming),
    upcoming_buckets: [0, 1, 2, 3].map((index) => add((row) => row.upcoming_buckets[index])),
    total: add((row) => row.total),
    documents: rows.reduce((total, row) => total + row.documents, 0),
    max_days_overdue: Math.max(0, ...rows.map((row) => row.max_days_overdue)),
  };
}

export function statementConcept(row: StatementRow): string {
  if (row.kind === 'payment') return ['Pago', paymentMethodLabel(row.method).toLowerCase()].filter(Boolean).join(' · ');
  if (row.kind === 'credit_note') return 'Nota de crédito';
  return `${row.invoice ? 'Factura' : 'Venta'} ${row.is_credit ? 'crédito' : 'contado'}`;
}

export interface PaymentSplit {
  row: StatementRow;
  paid: number;
  left: number;
}

/** Igual que el servidor: primero lo que vence antes. */
export function splitPayment(rows: StatementRow[], amount: number): PaymentSplit[] {
  let remaining = roundMoney(amount || 0);
  return [...rows]
    .sort(
      (a, b) =>
        (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.date.localeCompare(b.date) || a.folio.localeCompare(b.folio),
    )
    .map((row) => {
      const balance = row.balance ?? 0;
      const paid = roundMoney(Math.max(0, Math.min(remaining, balance)));
      remaining = roundMoney(remaining - paid);
      return { row, paid, left: roundMoney(balance - paid) };
    });
}

/** Dígito verificador de la CLABE. */
export function isValidClabe(value: string): boolean {
  if (!/^\d{18}$/.test(value)) return false;
  const weights = [3, 7, 1];
  const sum = [...value.slice(0, 17)].reduce((total, digit, index) => total + ((Number(digit) * weights[index % 3]) % 10), 0);
  return (10 - (sum % 10)) % 10 === Number(value[17]);
}

/** RFC con el que cada banco aparece en los complementos. */
export const BANKS = [
  { name: 'Banregio', rfc: 'BRM940216EQ6' },
  { name: 'BBVA', rfc: 'BBA830831LJ2' },
  { name: 'Banorte', rfc: 'BMN930209927' },
  { name: 'Santander', rfc: 'BSM970519DU8' },
  { name: 'Banamex', rfc: 'BNM840515VB1' },
  { name: 'HSBC', rfc: 'HMI950125KG8' },
  { name: 'Scotiabank', rfc: 'SIN9412025I4' },
  { name: 'BanBajío', rfc: 'BBA940707IE1' },
  { name: 'Inbursa', rfc: 'BII931004P61' },
  { name: 'Afirme', rfc: 'BAF950102JP5' },
] as const;
