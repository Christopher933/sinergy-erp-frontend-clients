const pad = (value: number) => String(value).padStart(2, '0');

/** Día local como AAAA-MM-DD (sin pasar por UTC). */
export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return isoDay(new Date(year, month - 1, date + days));
}

/** Los siete días (lunes a domingo) de la semana de `day`. */
export function weekOf(day: string): string[] {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = (new Date(year, month - 1, date).getDay() + 6) % 7;
  const monday = addDays(day, -weekday);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}
