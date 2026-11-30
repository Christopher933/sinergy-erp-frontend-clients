import { BUSINESS_TIME_ZONE } from '../../../core/utils/api-datetime.util';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'] as const;
const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'] as const;
const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;

export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function parseIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function toIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

export function mondayOf(iso: string): string {
  const date = parseIso(iso);
  const weekday = date.getDay();
  const diff = weekday === 0 ? -6 : 1 - weekday;
  return addDays(iso, diff);
}

export function weekdayLabel(iso: string): string {
  return WEEKDAYS[parseIso(iso).getDay()];
}

export function weekdayName(iso: string): string {
  return WEEKDAYS_LONG[parseIso(iso).getDay()];
}

export function dayNumber(iso: string): number {
  return parseIso(iso).getDate();
}

/** Rango de la barra: "Nov 23 – 29, 2026". */
export function formatWeekRange(start: string, end: string): string {
  const from = parseIso(start);
  const to = parseIso(end);
  const left = `${MONTHS[from.getMonth()]} ${from.getDate()}`;
  const right =
    from.getMonth() === to.getMonth()
      ? `${to.getDate()}, ${to.getFullYear()}`
      : `${MONTHS[to.getMonth()]} ${to.getDate()}, ${to.getFullYear()}`;
  return `${left} – ${right}`;
}
