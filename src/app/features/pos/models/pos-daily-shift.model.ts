export interface PosSellerUser {
  id: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  pos_user_code?: number | null;
}

export interface ValidateCashierCodeResponse {
  cashier: PosSellerUser;
}

export interface ValidateSellerCodeResponse {
  seller: PosSellerUser;
  terminal_user?: {
    id?: string;
    pos_user_type?: string;
    billing_branch?: PosDailyShiftBranch & {
      fiscal_configuration_id?: string;
      fiscal_configuration?: { id?: string; razon_social?: string; rfc?: string };
    };
  };
  daily_shift?: PosDailyShiftDetail | null;
  requires_daily_shift?: boolean;
}

export type PosDailyShiftStatus = 'open' | 'closed';

export interface PosDailyShiftUser {
  id: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  pos_user_type?: 'VENTAS' | 'COBRANZA' | 'AMBOS';
}

export interface PosDailyShiftBranch {
  id: string;
  code?: string;
  display_name?: string;
}

export interface UnclosedShiftAlert {
  active: true;
  daily_shift_id: string;
  shift_date: string;
  today: string;
  days_open: number;
  title: string;
  message: string;
  severity: 'blocking';
}

export interface CurrentDailyShiftResponse {
  daily_shift: PosDailyShiftDetail | null;
  requires_previous_close: boolean;
  unclosed_shift_alert: UnclosedShiftAlert | null;
  usd_exchange_rate?: number | null;
  usd_exchange_rate_date?: string | null;
}

export interface PosDailyShiftListItem {
  id: string;
  shift_date: string;
  status: PosDailyShiftStatus | string;
  is_previous_day?: boolean;
  opening_cash_mxn?: number | string | null;
  opening_cash_usd?: number | string | null;
  terminal_user?: PosDailyShiftUser | null;
  billing_branch_id?: string | null;
  billing_branch?: PosDailyShiftBranch | null;
  sales_summary?: {
    total_mxn?: number | string;
    sales_count?: number;
  } | null;
  totals?: {
    partial_shifts_count?: number;
    removed_total_mxn?: number | string;
    removed_total_usd?: number | string;
    sales_total_mxn?: number | string;
  } | null;
  partial_shifts_count?: number;
  partial_shifts?: PosDailyShiftPartial[];
}

export interface PosDailyShiftDenomination {
  currency: 'MXN' | 'USD';
  denomination: number;
  bill_count: number;
  amount?: number | string;
}

export interface PosDailyShiftPartial {
  id: string;
  sequence?: number;
  partial_number?: number;
  total_mxn?: number | string;
  total_usd?: number | string;
  removed_total_mxn?: number | string;
  removed_total_usd?: number | string;
  notes?: string | null;
  created_at?: string;
  performed_by_user?: PosDailyShiftUser & { pos_user_code?: number | null };
  denominations?: PosDailyShiftDenomination[];
  /** Tipo de cambio guardado al hacer el parcial. */
  usd_exchange_rate?: number | null;
  /** Pesos + dólares × tipo de cambio (como el ticket de retiro). */
  total_in_mxn?: number | null;
}

export interface PosDailyShiftCashDrawer {
  opening_cash_mxn?: number | string;
  opening_cash_usd?: number | string;
  collected_cash_mxn?: number | string;
  collected_cash_usd?: number | string;
  collected_transfer_mxn?: number | string;
  collected_card_mxn?: number | string;
  collected_check_mxn?: number | string;
  collected_check_usd?: number | string;
  collected_credit_mxn?: number | string;
  removed_total_mxn?: number | string;
  removed_total_usd?: number | string;
  expected_cash_mxn?: number | string;
  expected_cash_usd?: number | string;
  closing_cash_mxn?: number | string | null;
  closing_cash_usd?: number | string | null;
  cash_difference_mxn?: number | string | null;
  cash_difference_usd?: number | string | null;
  closing_denominations?: Array<{
    currency: 'MXN' | 'USD';
    denomination: number;
    bill_count: number;
    amount?: number | string;
  }> | null;
  outflow_total_mxn?: number;
  outflow_total_usd?: number;
}

/** Orden cobrada, abono o anticipo dentro de un tramo del corte. */
export interface PosLedgerEntry {
  kind: 'sale' | 'abono' | 'advance';
  at: string;
  folio: string | null;
  sales_order_id: string | null;
  customer_name: string | null;
  total_mxn: number;
  cash_mxn: number;
  cash_usd: number;
  other_mxn: number;
  method_label: string | null;
}

/** Salida de dinero (Gasto / Vale). */
export interface PosLedgerOutflow {
  id: string;
  at: string;
  currency: 'MXN' | 'USD';
  amount: number;
  reason: 'expense' | 'voucher';
  reason_label: string;
  comment: string | null;
  partial_number: number | null;
}

/** Lo que recogió cada parcial (por hora). `partial_number` null = sigue en caja. */
export interface PosLedgerSegment {
  partial_number: number | null;
  entries: PosLedgerEntry[];
  outflows: PosLedgerOutflow[];
  cash_in_mxn: number;
  cash_in_usd: number;
  cash_in_total_mxn: number;
  usd_exchange_rate: number | null;
}

export type PosCashMovementKind = 'opening' | 'sale' | 'abono' | 'advance' | 'outflow' | 'partial' | 'closing';

/** Movimiento de caja en orden de hora (Contabilidad · Caja del día). */
export interface PosCashMovement {
  kind: PosCashMovementKind;
  at: string;
  title: string;
  detail: string | null;
  folio: string | null;
  sales_order_id: string | null;
  customer_name: string | null;
  cash_mxn: number;
  cash_usd: number;
  other_mxn: number;
  method_label: string | null;
  partial_number: number | null;
}

/** Saldo de caja SIN el fondo inicial. */
export interface PosCashBalance {
  collected_mxn: number;
  collected_usd: number;
  collected_in_mxn: number;
  removed_mxn: number;
  removed_usd: number;
  removed_in_mxn: number;
  outflow_mxn: number;
  outflow_usd: number;
  outflow_in_mxn: number;
  mxn: number;
  usd: number;
  total_in_mxn: number;
}

export interface PosDailyShiftDetail extends PosDailyShiftListItem {
  notes?: string | null;
  closed_at?: string | null;
  partial_shifts?: PosDailyShiftPartial[];
  cash_drawer?: PosDailyShiftCashDrawer | null;
  usd_exchange_rate?: number | null;
  /** Fondo de caja (aparte, no cuenta para el saldo). */
  opening_fund?: { mxn: number; usd: number; total_in_mxn: number } | null;
  cash_balance?: PosCashBalance | null;
  /** Al cierre: contado y lo que se entrega (contado − fondo). */
  closing_summary?: {
    counted_mxn: number;
    counted_usd: number;
    counted_in_mxn: number;
    delivered_mxn: number;
    delivered_usd: number;
    delivered_in_mxn: number;
  } | null;
  segments?: PosLedgerSegment[];
  abonos?: PosLedgerEntry[];
  /** Abonos a crédito: aparte, no suman al saldo de caja. */
  abonos_totals?: { cash_mxn: number; other_mxn: number; total_mxn: number } | null;
  outflows?: PosLedgerOutflow[];
  movements?: PosCashMovement[];
  advance_payments?: Array<{
    id: string;
    folio: string;
    payment_method: string;
    payment_method_label: string;
    amount_mxn: number;
    document_total?: number;
    amount_pending?: number;
    payer_summary?: string | null;
  }>;
}

export interface OpenDailyShiftResponse {
  message?: string;
  daily_shift: PosDailyShiftDetail;
  queued_sales_assigned?: number;
}

export interface PosDailyShiftListResponse {
  data: PosDailyShiftListItem[];
  total: number;
}

export function parsePosMoney(value: unknown): number {
  if (value == null || value === '') {
    return 0;
  }
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function expectedCashInDrawer(
  opening: number,
  collectedCash: number,
  removed: number,
): number {
  return Math.round((opening + collectedCash - removed + Number.EPSILON) * 100) / 100;
}

export function cashDifferenceType(
  counted: number,
  expected: number,
): 'exact' | 'surplus' | 'shortage' {
  const diff = Math.round((counted - expected + Number.EPSILON) * 100) / 100;
  if (diff > 0.009) {
    return 'surplus';
  }
  if (diff < -0.009) {
    return 'shortage';
  }
  return 'exact';
}

/** `USD 200.00` */
export function formatPosUsd(value: unknown): string {
  return `USD ${parsePosMoney(value).toFixed(2)}`;
}

/** Pesos y dólares en una línea: `$11,000.00 + USD 200.00`. */
export function formatPosMixed(mxn: unknown, usd: unknown): string {
  const usdValue = parsePosMoney(usd);
  return Math.abs(usdValue) > 0.004
    ? `${formatPosMoney(mxn)} + ${formatPosUsd(usdValue)}`
    : formatPosMoney(mxn);
}

export function formatPosMoney(value: unknown): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(parsePosMoney(value));
}

export function dailyShiftTerminalLabel(shift: PosDailyShiftListItem): string {
  const user = shift.terminal_user;
  if (!user) {
    return '—';
  }
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  return name || user.email || '—';
}

export function dailyShiftBranchId(
  shift: PosDailyShiftListItem | null | undefined,
): string | null {
  if (!shift) {
    return null;
  }
  const nested = shift.billing_branch?.id;
  if (nested != null && String(nested).trim() !== '') {
    return String(nested).trim();
  }
  const root = shift.billing_branch_id;
  if (root != null && String(root).trim() !== '') {
    return String(root).trim();
  }
  return null;
}

export function dailyShiftMatchesBranch(
  shift: PosDailyShiftListItem | null | undefined,
  billingBranchId: string | null | undefined,
): boolean {
  if (!shift) {
    return false;
  }
  // GET current ya viene filtrado por sucursal. Sin ids no ocultar el corte.
  const sessionBranchId = billingBranchId != null ? String(billingBranchId).trim() : '';
  if (!sessionBranchId) {
    return true;
  }
  const shiftBranchId = dailyShiftBranchId(shift);
  if (!shiftBranchId) {
    return false;
  }
  return shiftBranchId === sessionBranchId;
}

export function dailyShiftBranchLabel(shift: PosDailyShiftListItem): string {
  const branch = shift.billing_branch;
  if (!branch) {
    return '—';
  }
  return branch.display_name?.trim() || branch.code?.trim() || '—';
}

export function posUserDisplayLabel(
  user: (PosDailyShiftUser & { pos_user_code?: number | null }) | null | undefined,
  fallback = '—'
): string {
  if (!user) {
    return fallback;
  }
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  const code = user.pos_user_code != null ? ` (${user.pos_user_code})` : '';
  if (name) {
    return `${name}${code}`;
  }
  return user.email || fallback;
}

export function partialPerformedByLabel(
  partial: PosDailyShiftPartial,
  terminalFallback?: PosDailyShiftUser | null
): string {
  if (partial.performed_by_user) {
    return posUserDisplayLabel(partial.performed_by_user);
  }
  if (terminalFallback) {
    return posUserDisplayLabel(terminalFallback, 'Terminal caja');
  }
  return 'Terminal caja';
}

export function normalizeDailyShiftStatus(status: unknown): PosDailyShiftStatus | string | null {
  if (status == null) {
    return null;
  }
  if (typeof status === 'object') {
    const obj = status as Record<string, unknown>;
    return normalizeDailyShiftStatus(obj['code'] ?? obj['name'] ?? obj['value'] ?? obj['status']);
  }
  const normalized = String(status).trim().toLowerCase();
  if (normalized === 'open' || normalized === 'abierto' || normalized === 'opened' || normalized === 'activo') {
    return 'open';
  }
  if (normalized === 'closed' || normalized === 'cerrado' || normalized === 'closed_day') {
    return 'closed';
  }
  return String(status);
}

export function normalizeDailyShiftDetail(raw: unknown): PosDailyShiftDetail | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const source = raw as Record<string, unknown>;
  if (!source['id'] && !source['status'] && !source['is_open']) {
    return null;
  }

  const shift = { ...(source as unknown as PosDailyShiftDetail) };
  const normalizedStatus = normalizeDailyShiftStatus(
    source['is_open'] === true ? 'open' : source['is_open'] === false ? 'closed' : shift.status
  );
  if (normalizedStatus) {
    shift.status = normalizedStatus;
  }
  return shift;
}

export function dailyShiftStatusLabel(status: string | undefined): string {
  const normalized = normalizeDailyShiftStatus(status);
  return normalized === 'open' ? 'Abierto' : normalized === 'closed' ? 'Cerrado' : status ?? '—';
}

/** Día de corte tal como viene (`YYYY-MM-DD`). No usar `new Date('YYYY-MM-DD')`: eso es medianoche UTC y en esta zona se ve un día antes. */
export function formatPosShiftDate(
  value: string | null | undefined,
  withYear = false,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? '').trim());
  if (!match) {
    return String(value ?? '').trim() || '—';
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) {
    return match[0];
  }
  return date.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' as const } : {}),
  });
}

export function dailyShiftIsOpen(shift: PosDailyShiftListItem | null | undefined): boolean {
  if (!shift) {
    return false;
  }
  const status = normalizeDailyShiftStatus(shift.status);
  if (status === 'closed') {
    return false;
  }
  const record = shift as PosDailyShiftListItem & { is_open?: boolean };
  if (typeof record.is_open === 'boolean') {
    return record.is_open;
  }
  return status === 'open';
}

export function parseUnclosedShiftAlert(raw: unknown): UnclosedShiftAlert | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const source = raw as Record<string, unknown>;
  const dailyShiftId = String(source['daily_shift_id'] ?? '').trim();
  const shiftDate = String(source['shift_date'] ?? '').slice(0, 10);
  if (!dailyShiftId) {
    return null;
  }

  const daysOpen = Number(source['days_open']);
  return {
    active: true,
    daily_shift_id: dailyShiftId,
    shift_date: shiftDate,
    today: String(source['today'] ?? '').slice(0, 10),
    days_open: Number.isFinite(daysOpen) && daysOpen > 0 ? daysOpen : 1,
    title: String(source['title'] ?? 'Corte del día anterior sin cerrar'),
    message:
      String(source['message'] ?? '').trim() ||
      `No se cerró el corte del ${shiftDate || 'día anterior'}. Es necesario cerrarlo para continuar.`,
    severity: 'blocking',
  };
}

export function unclosedAlertFromShift(shift: PosDailyShiftListItem): UnclosedShiftAlert {
  const shiftDate = String(shift.shift_date ?? '').slice(0, 10);
  return {
    active: true,
    daily_shift_id: shift.id,
    shift_date: shiftDate,
    today: '',
    days_open: 1,
    title: 'Corte del día anterior sin cerrar',
    message: `No se cerró el corte del ${shiftDate || 'día anterior'}. Caja debe cerrarlo para continuar.`,
    severity: 'blocking',
  };
}

export function dailyShiftSalesTotal(shift: PosDailyShiftListItem): number {
  return (
    parsePosMoney(shift.totals?.sales_total_mxn) ||
    parsePosMoney(shift.sales_summary?.total_mxn)
  );
}

export function dailyShiftPartialCount(shift: PosDailyShiftListItem): number {
  const fromPartials = shift.partial_shifts?.length;
  if (typeof fromPartials === 'number' && fromPartials > 0) {
    return fromPartials;
  }
  return shift.totals?.partial_shifts_count ?? shift.partial_shifts_count ?? 0;
}

export function sumPartialDenominations(
  denominations: PosDailyShiftDenomination[] | undefined,
  currency: 'MXN' | 'USD'
): number {
  if (!denominations?.length) {
    return 0;
  }
  return denominations.reduce((sum, item) => {
    if (item.currency !== currency) {
      return sum;
    }
    const amount =
      item.amount != null && item.amount !== ''
        ? parsePosMoney(item.amount)
        : parsePosMoney(item.denomination) * parsePosMoney(item.bill_count);
    return sum + amount;
  }, 0);
}

export function partialShiftTotalMxn(partial: PosDailyShiftPartial): number {
  const fromTotal = parsePosMoney(partial.total_mxn);
  if (fromTotal > 0) {
    return fromTotal;
  }
  const fromRemoved = parsePosMoney(partial.removed_total_mxn);
  if (fromRemoved > 0) {
    return fromRemoved;
  }
  return sumPartialDenominations(partial.denominations, 'MXN');
}

export function partialShiftTotalUsd(partial: PosDailyShiftPartial): number {
  const fromTotal = parsePosMoney(partial.total_usd);
  if (fromTotal > 0) {
    return fromTotal;
  }
  const fromRemoved = parsePosMoney(partial.removed_total_usd);
  if (fromRemoved > 0) {
    return fromRemoved;
  }
  return sumPartialDenominations(partial.denominations, 'USD');
}

export function partialShiftSequence(partial: PosDailyShiftPartial, index: number): number {
  return partial.partial_number ?? partial.sequence ?? index + 1;
}

export function dailyShiftRemovedTotal(shift: PosDailyShiftListItem): number {
  if (shift.totals?.removed_total_mxn != null) {
    const fromTotals = parsePosMoney(shift.totals.removed_total_mxn);
    if (fromTotals > 0) {
      return fromTotals;
    }
  }
  if (!shift.partial_shifts?.length) {
    return 0;
  }
  return shift.partial_shifts.reduce(
    (sum, partial) => sum + partialShiftTotalMxn(partial),
    0
  );
}

export function partialShiftTotalLabel(partial: PosDailyShiftPartial): string {
  const mxn = partialShiftTotalMxn(partial);
  const usd = partialShiftTotalUsd(partial);
  if (usd > 0 && mxn > 0) {
    return `${formatPosMoney(mxn)} + USD ${usd.toFixed(2)}`;
  }
  if (usd > 0) {
    return `USD ${usd.toFixed(2)}`;
  }
  return formatPosMoney(mxn);
}
