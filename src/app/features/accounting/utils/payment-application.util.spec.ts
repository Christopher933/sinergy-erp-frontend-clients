import { describe, expect, it } from 'vitest';
import { ApplicationDocument } from '../models/payment-application.model';
import { buildApplicationRows, distribute, orderAmounts } from './payment-application.util';

const doc = (id: string, due_date: string, balance: number, invoice_id: string | null = null, branch = 'NORTE') =>
  ({
    sales_order_id: id,
    folio: id,
    branch,
    invoice_id,
    invoice: invoice_id ? `VTI-${invoice_id}` : null,
    payment_method: invoice_id ? 'PPD' : null,
    currency: 'MXN',
    date: '2026-12-01',
    due_date,
    total: balance,
    balance,
  }) as ApplicationDocument;

const rows = buildApplicationRows([
  doc('C', '2026-12-30', 50),
  doc('B', '2026-12-10', 20.2, 'f1', 'SUR'),
  doc('A', '2026-12-10', 100.1, 'f1'),
]);

describe('aplicar pagos', () => {
  it('junta las ventas de una factura en un renglón, con sus sucursales', () => {
    expect(rows.map((row) => [row.kind, row.folio, row.balance, row.branches])).toEqual([
      ['invoice', 'VTI-f1', 120.3, ['NORTE', 'SUR']],
      ['remission', 'C', 50, ['NORTE']],
    ]);
  });

  it('reparte lo recibido por vencimiento y lo baja a cada venta sin perder centavos', () => {
    const picked = distribute(rows, 130.31);
    expect([...picked.values()]).toEqual([120.3, 10.01]);
    expect(orderAmounts(rows, picked).map((part) => [part.order.folio, part.amount])).toEqual([
      ['A', 100.1],
      ['B', 20.2],
      ['C', 10.01],
    ]);
  });

  it('un abono a la factura cubre primero su venta más vieja', () => {
    expect(orderAmounts(rows, new Map([[rows[0].key, 110]])).map((part) => part.amount)).toEqual([100.1, 9.9]);
  });
});
