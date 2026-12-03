import { formatDate } from '@angular/common';

// Fechas de calendario (YYYY-MM-DD) siempre en hora local: `new Date('2026-12-02')`
// se interpreta en UTC y en México cae en el día anterior.

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Lunes de la semana de `date`. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

/** Formato estándar de la app: 'MMM d yy' (p. ej. "Dec 2 26"). */
export function shortDate(value: string | Date | null | undefined): string {
  const date = typeof value === 'string' ? parseIsoDate(value) : value;
  return date ? formatDate(date, 'MMM d yy', 'en-US') : '—';
}

export const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Día corto en español con lunes = 0. */
export function weekdayShort(date: Date): string {
  return WEEKDAY_SHORT[(date.getDay() + 6) % 7];
}
