import { InventoryAdjustmentStatus } from '../models/inventory-adjustment.model';

/** Tono del punto de estado (`.lp-status[data-tone]`). */
export function adjustmentStatusTone(status: InventoryAdjustmentStatus | null | undefined): string {
  switch (status) {
    case 'draft':
      return 'info';
    case 'submitted':
      return 'warn';
    case 'posted':
      return 'good';
    default:
      return 'neutral';
  }
}

/** "$1,234.56" o "—". */
export function adjustmentMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const parsed = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(parsed)) return '—';
  return parsed.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Costo que hereda el lote nuevo en una reclasificación:
 * costo origen × cantidad que sale ÷ cantidad que entra (mismo cálculo que el API).
 */
export function inheritedUnitCost(
  sourceUnitCost: string | number | null | undefined,
  sourceQuantity: string | number | null | undefined,
  quantity: string | number | null | undefined,
): number | null {
  const cost = Number(sourceUnitCost);
  const out = Number(sourceQuantity);
  const inn = Number(quantity);
  if (sourceUnitCost === null || sourceUnitCost === undefined || sourceUnitCost === '') return null;
  if (!Number.isFinite(cost) || !(out > 0) || !(inn > 0)) return null;
  return Math.round(((cost * out) / inn) * 10000) / 10000;
}
