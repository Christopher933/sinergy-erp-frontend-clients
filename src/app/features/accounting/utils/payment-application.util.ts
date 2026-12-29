import { ApplicationDocument, ApplicationRow } from '../models/payment-application.model';
import { roundMoney } from './receivables.util';

const byDue = <T extends { due_date: string; date: string; folio: string }>(a: T, b: T) =>
  a.due_date.localeCompare(b.due_date) || a.date.localeCompare(b.date) || a.folio.localeCompare(b.folio);

/** Las ventas de una misma factura son un solo renglón; cada remisión es el suyo. Primero lo que vence antes. */
export function buildApplicationRows(documents: ApplicationDocument[]): ApplicationRow[] {
  const rows = new Map<string, ApplicationRow>();
  for (const document of [...documents].sort(byDue)) {
    const key = document.invoice_id ? `invoice:${document.invoice_id}` : `order:${document.sales_order_id}`;
    const row = rows.get(key);
    if (!row) {
      rows.set(key, {
        key,
        kind: document.invoice_id ? 'invoice' : 'remission',
        folio: document.document_folio ?? document.invoice ?? document.folio,
        invoice: document.invoice,
        document_kind: document.document_kind,
        invoice_id: document.invoice_id,
        payment_method: document.payment_method,
        orders: [document],
        branches: [document.branch],
        currency: document.currency,
        date: document.date,
        due_date: document.due_date,
        total: document.total,
        balance: document.balance,
      });
      continue;
    }
    row.orders.push(document);
    if (!row.branches.includes(document.branch)) row.branches.push(document.branch);
    row.total = roundMoney(row.total + document.total);
    row.balance = roundMoney(row.balance + document.balance);
  }
  return [...rows.values()];
}

/** Reparte un importe entre los renglones, del que vence antes al que vence después. */
export function distribute(rows: ApplicationRow[], amount: number): Map<string, number> {
  let left = roundMoney(amount);
  const picked = new Map<string, number>();
  for (const row of rows) {
    const part = roundMoney(Math.min(left, row.balance));
    if (part <= 0) continue;
    picked.set(row.key, part);
    left = roundMoney(left - part);
  }
  return picked;
}

/** Baja lo aplicado de cada renglón a sus ventas: así lo recibe el servidor. */
export function orderAmounts(rows: ApplicationRow[], picked: ReadonlyMap<string, number>) {
  const parts: Array<{ order: ApplicationDocument; amount: number }> = [];
  for (const row of rows) {
    let left = roundMoney(picked.get(row.key) ?? 0);
    for (const order of row.orders) {
      const amount = roundMoney(Math.min(left, order.balance));
      if (amount <= 0) continue;
      parts.push({ order, amount });
      left = roundMoney(left - amount);
    }
  }
  return parts;
}
