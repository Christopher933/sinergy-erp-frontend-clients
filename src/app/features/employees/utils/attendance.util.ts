/** Utilidades de presentación de checadas (hora de 12 horas, fechas locales, tiempo trabajado). */

/** 'YYYY-MM-DD' como fecha local (sin desfase por UTC). */
export function localDateOf(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return y ? new Date(y, m - 1, d) : null;
}

/**
 * Hora de 12 horas ("8:05 a. m.", "6:30 p. m.") a partir de 'HH:mm', 'HH:mm:ss'
 * o 'YYYY-MM-DD HH:mm:ss'.
 */
export function time12h(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /(\d{1,2}):(\d{2})/.exec(value.length > 8 ? value.slice(11) : value);
  if (!match) return '—';
  const h = Number(match[1]);
  const suffix = h < 12 ? 'a. m.' : 'p. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${match[2]} ${suffix}`;
}

/** Tiempo entre la primera y la última checada del día ("9h 05m"); "—" si solo hay una. */
export function workedLabel(day: { punch_count: number; first_punch: string; last_punch: string }): string {
  if (day.punch_count < 2) return '—';
  const a = new Date(day.first_punch.replace(' ', 'T')).getTime();
  const b = new Date(day.last_punch.replace(' ', 'T')).getTime();
  const mins = Math.max(0, Math.round((b - a) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}
