import { describe, expect, it } from 'vitest';
import { addDays, weekOf } from './week.util';
import { documentCounts } from '../models/delivery-billing.model';

describe('semana de Facturación', () => {
  it('va de lunes a domingo, también al cruzar de año', () => {
    expect(weekOf('2026-12-28')[0]).toBe('2026-12-28');
    expect(weekOf('2027-01-03')).toEqual(weekOf('2026-12-28'));
    expect(weekOf('2027-01-03')[6]).toBe('2027-01-03');
  });

  it('suma días sin moverse por horario', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
  });
});

describe('documentCounts', () => {
  it('junta contado y crédito como facturas', () => {
    expect(documentCounts(['CN', 'CR', 'RE', null])).toBe('2 facturas · 1 remisión');
    expect(documentCounts([])).toBe('');
  });
});
