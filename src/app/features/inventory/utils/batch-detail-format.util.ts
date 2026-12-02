import { parseApiDateTime } from '../../../core/utils/api-datetime.util';

/** Meses cortos del formato de fechas del sistema (`Aug 3 26`). */
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const QTY_FORMAT = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });
const MONEY_FORMAT = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Convierte a número; texto vacío o inválido regresa null. */
export function toBatchNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

/** Fecha `MMM d yy` (p. ej. "Aug 18 26"). Vacío → "—". */
export function formatBatchShortDate(value: string | Date | null | undefined): string {
  const date = parseApiDateTime(value);
  if (!date) return '—';
  const year = String(date.getFullYear()).slice(-2);
  return `${MONTHS_SHORT_EN[date.getMonth()]} ${date.getDate()} ${year}`;
}

/** Fecha `MMM d yy` + hora corta (p. ej. "Aug 18 26 · 3:05 pm"). */
export function formatBatchShortDateTime(value: string | Date | null | undefined): string {
  const date = parseApiDateTime(value);
  if (!date) return '—';
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours < 12 ? 'am' : 'pm';
  const hour12 = hours % 12 || 12;
  return `${formatBatchShortDate(date)} · ${hour12}:${minutes} ${period}`;
}

/** Cantidad con separador de miles es-MX y hasta 3 decimales. Vacío → "—". */
export function formatBatchQty(value: string | number | null | undefined): string {
  const parsed = toBatchNumber(value);
  return parsed === null ? '—' : QTY_FORMAT.format(parsed);
}

/** Monto con 2 decimales y separador de miles es-MX. Vacío → "—". */
export function formatBatchMoney(value: string | number | null | undefined): string {
  const parsed = toBatchNumber(value);
  return parsed === null ? '—' : MONEY_FORMAT.format(parsed);
}
