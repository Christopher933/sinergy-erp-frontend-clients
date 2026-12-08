/**
 * Precio de la siguiente lista cuando la lista del cliente no tiene precio (PRE-02).
 *
 * Regla:
 * 1. Si la lista pedida tiene precio > 0 para la unidad, se usa esa.
 * 2. Si no (sin renglón o precio 0), se busca en las listas con número mayor, en orden
 *    ascendente (L2 → L3 → L4…).
 * 3. Si ninguna mayor tiene precio, se da la vuelta desde la lista más baja hacia arriba
 *    (L1 → …) hasta antes de la lista pedida.
 * Solo cuentan las opciones que manda el backend (listas activas) con `list_number`.
 */
export interface PriceListOptionLike {
  price_list_id?: string | number | null;
  id?: string | number | null;
  price_list_name?: string | null;
  list_number?: number | string | null;
  price?: number | string | null;
}

export interface ResolvedPriceListOption<T extends PriceListOptionLike> {
  option: T;
  /** true cuando el precio salió de otra lista (no de la pedida). */
  isFallback: boolean;
  /** Número de la lista de donde salió el precio (para la pista "Precio de L3"). */
  listNumber: number | null;
}

export function priceListOptionId(option: PriceListOptionLike | null | undefined): string {
  return String(option?.price_list_id ?? option?.id ?? '').trim();
}

function listNumberOf(option: PriceListOptionLike): number | null {
  const value = Number(option.list_number);
  return option.list_number != null && Number.isFinite(value) ? value : null;
}

function hasPrice(option: PriceListOptionLike): boolean {
  const value = Number(option.price);
  return Number.isFinite(value) && value > 0;
}

/**
 * Elige la opción de precio para la lista pedida o, si no tiene precio, la siguiente disponible.
 * `targetListNumber` es el número de la lista pedida (viene de las listas del cliente porque si
 * la lista no tiene precio tampoco viene en las opciones). Devuelve null si nada tiene precio.
 */
export function resolvePriceListOption<T extends PriceListOptionLike>(
  options: readonly T[] | null | undefined,
  targetListId: string | null | undefined,
  targetListNumber: number | null | undefined,
): ResolvedPriceListOption<T> | null {
  const rows = Array.isArray(options) ? options : [];
  const wanted = String(targetListId ?? '').trim();
  if (!wanted) return null;

  const exact = rows.find((row) => priceListOptionId(row) === wanted);
  if (exact && hasPrice(exact)) {
    return { option: exact, isFallback: false, listNumber: listNumberOf(exact) };
  }

  const target =
    targetListNumber != null && Number.isFinite(Number(targetListNumber))
      ? Number(targetListNumber)
      : exact
        ? listNumberOf(exact)
        : null;
  if (target == null) return null;

  const candidates = rows
    .filter((row) => priceListOptionId(row) !== wanted && hasPrice(row) && listNumberOf(row) != null)
    .sort((a, b) => (listNumberOf(a) as number) - (listNumberOf(b) as number));
  const next =
    candidates.find((row) => (listNumberOf(row) as number) > target) ??
    candidates.find((row) => (listNumberOf(row) as number) < target);
  return next ? { option: next, isFallback: true, listNumber: listNumberOf(next) } : null;
}

/** Texto corto de la pista: "Precio de L3". */
export function priceListFallbackLabel(listNumber: number | null | undefined, name?: string | null): string {
  return listNumber != null ? `Precio de L${listNumber}` : `Precio de ${name || 'otra lista'}`;
}

export const PRICE_LIST_FALLBACK_TOOLTIP = 'Sin precio en su lista; se tomó de la siguiente disponible';
