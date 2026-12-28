import { describe, expect, it } from 'vitest';
import { AgingRow, StatementRow } from '../models/receivables.model';
import { filterAging, isValidClabe, periodRange, sortAging, splitPayment, sumAging } from './receivables.util';

const row = (name: string, overdue: number, upcoming: number) =>
  ({ name, overdue, upcoming, total: overdue + upcoming, overdue_buckets: [overdue, 0, 0, 0], upcoming_buckets: [0, upcoming, 0, 0], documents: 1, max_days_overdue: overdue ? 3 : 0 }) as AgingRow;

describe('receivables util', () => {
  const rows = [row('B', 10, 0), row('A', 0, 30), row('C', 5.1, 5.2)];

  it('ordena y filtra', () => {
    expect(sortAging(rows, 'overdue', true).map((item) => item.name)).toEqual(['B', 'C', 'A']);
    expect(sortAging(rows, 'name', false).map((item) => item.name)).toEqual(['A', 'B', 'C']);
    expect(filterAging(rows, 'upcoming').map((item) => item.name)).toEqual(['A', 'C']);
  });

  it('suma los tramos', () => {
    expect(sumAging(rows)).toMatchObject({ overdue: 15.1, upcoming: 35.2, total: 50.3, documents: 3, max_days_overdue: 3 });
  });

  it('reparte el pago por vencimiento', () => {
    const doc = (folio: string, due_date: string, balance: number) => ({ folio, due_date, balance, date: '2026-12-01' }) as StatementRow;
    const split = splitPayment([doc('2', '2026-12-20', 50), doc('1', '2026-12-10', 100)], 120.5);
    expect(split.map((item) => [item.row.folio, item.paid, item.left])).toEqual([['1', 100, 0], ['2', 20.5, 29.5]]);
  });

  it('periodos: la semana empieza en lunes', () => {
    const sunday = new Date(2026, 11, 27, 10);
    expect(periodRange('week', sunday)).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(periodRange('yesterday', new Date(2026, 11, 1))).toEqual({ from: '2026-11-30', to: '2026-11-30' });
    expect(periodRange('month', sunday)).toEqual({ from: '2026-12-01', to: '2026-12-27' });
    expect(periodRange('last-month', sunday)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodRange('last-month', new Date(2026, 0, 31))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('valida CLABE', () => {
    expect(isValidClabe('058028930182800170')).toBe(true);
    expect(isValidClabe('058028930182800171')).toBe(false);
  });
});
