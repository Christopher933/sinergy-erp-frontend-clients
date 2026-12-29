import { ScheduleFrequency } from '../models/customer-schedule.model';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export const SCHEDULE_FREQUENCIES: Array<{ id: ScheduleFrequency; label: string }> = [
  { id: 'weekly', label: 'Cada semana' },
  { id: 'biweekly', label: 'Cada 2 semanas' },
  { id: 'monthly', label: 'Cada mes' },
  { id: 'once', label: 'Una sola vez' },
];

/** «Cada lunes», «Cada 2 semanas, el lunes», «El 15 de cada mes». */
export function scheduleLabel(frequency: ScheduleFrequency, date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = DAYS[new Date(year, month - 1, day).getDay()];
  if (frequency === 'weekly') return `Cada ${weekday}`;
  if (frequency === 'biweekly') return `Cada 2 semanas, el ${weekday}`;
  if (frequency === 'monthly') return day > 28 ? 'A fin de cada mes' : `El ${day} de cada mes`;
  return 'Una sola vez';
}
