import { priceListFallbackLabel, resolvePriceListOption } from './price-list-fallback.util';

const option = (id: string, listNumber: number | null, price: number | string) => ({
  price_list_id: id,
  price_list_name: `Lista ${listNumber}`,
  list_number: listNumber,
  price,
});

describe('resolvePriceListOption', () => {
  it('usa la lista pedida si tiene precio', () => {
    const result = resolvePriceListOption([option('l1', 1, 10), option('l2', 2, 12)], 'l2', 2);
    expect(result?.option.price_list_id).toBe('l2');
    expect(result?.isFallback).toBe(false);
  });

  it('Aceituna: sin precio en L2 toma L3', () => {
    const result = resolvePriceListOption([option('l1', 1, 10), option('l3', 3, 9)], 'l2', 2);
    expect(result?.option.price_list_id).toBe('l3');
    expect(result?.isFallback).toBe(true);
    expect(result?.listNumber).toBe(3);
  });

  it('precio 0 cuenta como sin precio y salta a la siguiente mayor', () => {
    const result = resolvePriceListOption(
      [option('l2', 2, '0.00'), option('l4', 4, 8), option('l3', 3, 0)],
      'l2',
      2,
    );
    expect(result?.option.price_list_id).toBe('l4');
  });

  it('sin listas mayores da la vuelta desde L1', () => {
    const result = resolvePriceListOption([option('l2', 2, 11), option('l1', 1, 10)], 'l3', 3);
    expect(result?.option.price_list_id).toBe('l1');
    expect(result?.isFallback).toBe(true);
  });

  it('devuelve null si ninguna lista tiene precio o no hay lista pedida', () => {
    expect(resolvePriceListOption([option('l1', 1, 0)], 'l2', 2)).toBeNull();
    expect(resolvePriceListOption([option('l1', 1, 10)], '', 2)).toBeNull();
    expect(resolvePriceListOption([option('l1', 1, 10)], 'l2', null)).toBeNull();
  });
});

describe('priceListFallbackLabel', () => {
  it('muestra el número de lista', () => {
    expect(priceListFallbackLabel(3)).toBe('Precio de L3');
    expect(priceListFallbackLabel(null, 'Mayoreo')).toBe('Precio de Mayoreo');
  });
});
