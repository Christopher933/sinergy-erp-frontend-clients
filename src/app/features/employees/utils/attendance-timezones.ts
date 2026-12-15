/**
 * Zonas horarias de los relojes checadores (misma lista que el backend, attendance-timezone.util.ts).
 * El horario de verano lo calcula el ERP; en el reloj "Cambio de horario" va en OFF.
 */
export const ATTENDANCE_TIMEZONES: { value: string; label: string }[] = [
  { value: 'America/Tijuana', label: 'Tijuana / Mexicali' },
  { value: 'America/Hermosillo', label: 'Sonora' },
  { value: 'America/Mazatlan', label: 'Sinaloa / BCS / Nayarit' },
  { value: 'America/Ciudad_Juarez', label: 'Ciudad Juárez' },
  { value: 'America/Mexico_City', label: 'Centro (CDMX, Guadalajara, Monterrey)' },
  { value: 'America/Cancun', label: 'Quintana Roo' },
];

export const DEFAULT_ATTENDANCE_TIMEZONE = 'America/Tijuana';

export function timezoneLabel(value: string | null | undefined): string {
  return ATTENDANCE_TIMEZONES.find((z) => z.value === value)?.label ?? value ?? '—';
}
