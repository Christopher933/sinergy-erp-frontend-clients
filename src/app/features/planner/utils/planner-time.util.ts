/**
 * Hora de entrega corta para la tarjeta: «09:00» → «9 am», «14:30» → «2:30 pm».
 * Vacío o inválido → ''.
 */
export function shortDeliveryTime(value: string | null | undefined): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? '').trim());
  if (!match) return '';
  const hours = Number(match[1]);
  const minutes = match[2];
  if (hours > 23) return '';
  const suffix = hours < 12 ? 'am' : 'pm';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return minutes === '00' ? `${h12} ${suffix}` : `${h12}:${minutes} ${suffix}`;
}

/**
 * Hora de creación corta en la hora local del equipo: ISO UTC → «12:21 pm».
 * Es la que acomoda las tarjetas; la hora del cliente es opcional.
 */
export function shortCreatedTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return shortDeliveryTime(`${hh}:${mm}`);
}
