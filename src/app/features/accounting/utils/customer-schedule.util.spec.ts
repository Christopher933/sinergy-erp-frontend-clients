import { describe, expect, it } from 'vitest';
import { scheduleLabel } from './customer-schedule.util';

describe('scheduleLabel', () => {
  it('dice el día según la fecha elegida', () => {
    expect(scheduleLabel('weekly', '2026-12-28')).toBe('Cada lunes');
    expect(scheduleLabel('biweekly', '2026-12-30')).toBe('Cada 2 semanas, el miércoles');
    expect(scheduleLabel('monthly', '2027-01-15')).toBe('El 15 de cada mes');
    expect(scheduleLabel('monthly', '2027-01-31')).toBe('A fin de cada mes');
    expect(scheduleLabel('once', '2027-01-31')).toBe('Una sola vez');
  });
});
