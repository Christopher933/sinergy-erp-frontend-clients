import { describe, expect, it } from 'vitest';
import { adjustmentMoney, adjustmentStatusTone, inheritedUnitCost } from './inventory-adjustment.util';

describe('inventory-adjustment.util', () => {
  it('reparte el valor del lote origen entre la cantidad que entra', () => {
    expect(inheritedUnitCost('1200', '1', '12')).toBe(100);
    expect(inheritedUnitCost(45.5, 12, 12)).toBe(45.5);
  });

  it('sin costo o cantidades válidas no estima', () => {
    expect(inheritedUnitCost(null, 1, 12)).toBeNull();
    expect(inheritedUnitCost('10', '', '12')).toBeNull();
    expect(inheritedUnitCost('10', '1', '0')).toBeNull();
  });

  it('formatea pesos y estados', () => {
    expect(adjustmentMoney(null)).toBe('—');
    expect(adjustmentMoney('1234.5')).toContain('1,234.50');
    expect(adjustmentStatusTone('posted')).toBe('good');
    expect(adjustmentStatusTone('submitted')).toBe('warn');
  });
});
