/** Cálculos de la hoja de una versión. Misma fórmula de margen que el backend (price-update.util.ts). */

import { PurchaseRef, VersionList, VersionPrice, VersionRow, VersionUom } from '../models/price-list-version.model';

export interface ViewSlot {
  key: string;
  listId: string;
  uomId: string | null;
  uomName: string;
  uomTitle: string;
  factor: number;
  price: number | null;
  previous: number | null;
  calculated: number | null;
  /** El precio no coincide con el margen (capturado a mano). */
  manual: boolean;
  /** Distinto al precio vigente. */
  changed: boolean;
  direction: 'up' | 'down' | null;
  editable: boolean;
  text: string;
  previousText: string;
  /** Precio actual del catálogo (cuando la versión aún no trae precio para esta celda). */
  current: number | null;
  currentText: string;
  groupStart: boolean;
}

/** Celda de una lista en la hoja: sus unidades apiladas (solo las que existen). */
export interface ViewGroup {
  listId: string;
  editable: boolean;
  changed: boolean;
  slots: ViewSlot[];
}

export interface ViewRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  baseLabel: string;
  uoms: VersionUom[];
  prices: VersionPrice[];
  currentPrices: { price_list_id: string; product_uom_id: string; price: number }[];
  cost1: number | null;
  cost2: number | null;
  average: number | null;
  averageManual: boolean;
  previousAverage: number | null;
  changePct: number | null;
  cost1Text: string;
  cost2Text: string;
  averageText: string;
  previousAverageText: string;
  changeText: string;
  changeTone: 'up' | 'down' | 'flat' | 'none';
  purchase1Title: string;
  purchase2Title: string;
  hasChanges: boolean;
  slots: ViewSlot[];
  groups: ViewGroup[];
}

const money = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function meanCost(costs: Array<number | null>): number | null {
  const values = costs.filter((value): value is number => value != null && Number.isFinite(value));
  if (!values.length) return null;
  return round4(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function priceFromMargin(
  averageCost: number,
  marginPercent: number,
  uomFactor: number,
  baseFactor: number,
): number {
  const base = baseFactor > 0 ? baseFactor : 1;
  const factor = (uomFactor > 0 ? uomFactor : 1) / base;
  return round4(averageCost * factor * (1 + marginPercent / 100));
}

export function formatMoney(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return money.format(value);
}

export function editorValue(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  return String(round4(value));
}

export function parseAmount(raw: string): number | null | 'invalid' {
  const text = raw.trim().replace(/\s/g, '').replace(/^\$/, '');
  if (!text) return null;
  const normalized = text.includes('.') ? text.replace(/,/g, '') : text.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 'invalid';
  return round4(Number(normalized));
}

/** Fecha corta "Aug 3 26" desde "2026-08-03" o un timestamp. */
export function shortDate(value: string | null | undefined): string {
  if (!value) return '';
  const text = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return text;
  const [, y, m, d] = match;
  return `${MONTHS[Number(m) - 1]} ${Number(d)} ${y.slice(-2)}`;
}

export function validityText(from: string | null, to: string | null): string {
  if (from && to) return `${shortDate(from)} – ${shortDate(to)}`;
  if (from) return `Desde ${shortDate(from)}`;
  return 'Sin vigencia';
}

export function toView(row: VersionRow, lists: VersionList[]): ViewRow {
  const view: ViewRow = {
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.is_active,
    baseLabel: row.uoms[0] ? row.uoms[0].name : 'Sin unidad',
    uoms: row.uoms,
    prices: row.prices,
    currentPrices: row.current_prices ?? [],
    cost1: row.cost_1,
    cost2: row.cost_2,
    average: row.average_cost,
    averageManual: row.average_is_manual,
    previousAverage: row.previous_average_cost,
    changePct: row.cost_change_pct,
    cost1Text: '',
    cost2Text: '',
    averageText: '',
    previousAverageText: '',
    changeText: '',
    changeTone: 'none',
    purchase1Title: purchaseTitle(row.purchase_1, 'Última compra recibida, en unidad base'),
    purchase2Title: purchaseTitle(row.purchase_2, 'Compra anterior, en unidad base'),
    hasChanges: false,
    slots: [],
    groups: [],
  };
  return refreshView(view, lists);
}

/** Recalcula textos y celdas. `lists` = listas visibles, en orden. */
export function refreshView(row: ViewRow, lists: VersionList[]): ViewRow {
  const baseFactor = row.uoms[0]?.factor ?? 1;
  const slots: ViewSlot[] = [];
  for (const list of lists) {
    for (let index = 0; index < 2; index += 1) {
      const uom = row.uoms[index] ?? null;
      const saved = uom
        ? row.prices.find((price) => price.price_list_id === list.id && price.product_uom_id === uom.id)
        : undefined;
      const calculated =
        uom && row.average != null && list.margin_percent != null
          ? priceFromMargin(row.average, list.margin_percent, uom.factor, baseFactor)
          : null;
      const price = saved ? saved.price : null;
      const previous = saved ? saved.previous_price : null;
      const currentEntry = uom
        ? row.currentPrices.find((item) => item.price_list_id === list.id && item.product_uom_id === uom.id)
        : undefined;
      const current = price == null && currentEntry ? currentEntry.price : null;
      const manual = price != null && calculated != null && Math.abs(price - calculated) > 0.0001;
      const changed = price != null && (previous == null || Math.abs(price - previous) > 0.0001);
      const direction =
        changed && previous != null && price != null ? (price > previous ? 'up' : 'down') : null;
      slots.push({
        key: uom ? `${list.id}:${uom.id}` : `${list.id}:empty:${index}`,
        listId: list.id,
        uomId: uom?.id ?? null,
        uomName: uom?.name ?? '',
        uomTitle: uom ? `${uom.name}${uom.factor !== 1 ? ` × ${uom.factor}` : ''}` : '',
        factor: uom?.factor ?? 1,
        price,
        previous,
        calculated,
        manual,
        changed,
        direction,
        editable: list.editable,
        text: formatMoney(price),
        previousText: previous == null ? 'Nuevo' : formatMoney(previous),
        current,
        currentText: current == null ? '' : formatMoney(current),
        groupStart: index === 0,
      });
    }
  }

  const pct =
    row.average != null && row.previousAverage != null && row.previousAverage > 0
      ? Number((((row.average - row.previousAverage) / row.previousAverage) * 100).toFixed(1))
      : null;
  let changeTone: ViewRow['changeTone'] = 'none';
  let changeText = '—';
  if (pct != null) {
    changeTone = Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down';
    changeText = changeTone === 'flat' ? '0%' : `${pct > 0 ? '+' : ''}${pct}%`;
  }

  return {
    ...row,
    changePct: pct,
    cost1Text: formatMoney(row.cost1),
    cost2Text: formatMoney(row.cost2),
    averageText: formatMoney(row.average),
    previousAverageText: formatMoney(row.previousAverage),
    changeText,
    changeTone,
    hasChanges: row.prices.some(
      (price) => price.previous_price == null || Math.abs(price.price - price.previous_price) > 0.0001,
    ),
    slots,
    groups: lists.map((list) => {
      const own = slots.filter((slot) => slot.listId === list.id && slot.uomId);
      return { listId: list.id, editable: list.editable, changed: own.some((slot) => slot.changed), slots: own };
    }),
  };
}

/** Recalcula en pantalla las listas editables con margen (optimista, igual que el backend). */
export function applyMarginPrices(row: ViewRow, editableLists: VersionList[]): ViewRow {
  if (row.average == null || row.uoms.length === 0) return row;
  const baseFactor = row.uoms[0]?.factor ?? 1;
  const prices = [...row.prices];
  for (const list of editableLists) {
    if (list.margin_percent == null) continue;
    for (const uom of row.uoms) {
      const price = priceFromMargin(row.average, list.margin_percent, uom.factor, baseFactor);
      const index = prices.findIndex(
        (item) => item.price_list_id === list.id && item.product_uom_id === uom.id,
      );
      if (index >= 0) prices[index] = { ...prices[index], price };
      else prices.push({ price_list_id: list.id, product_uom_id: uom.id, price, previous_price: null });
    }
  }
  return { ...row, prices };
}

function purchaseTitle(purchase: PurchaseRef | null, fallback: string): string {
  if (!purchase) return `${fallback} · sin compra`;
  return `${purchase.folio} · ${shortDate(purchase.purchased_at)}. ${fallback}`;
}

function round4(value: number): number {
  return Number((Number(value) || 0).toFixed(4));
}
