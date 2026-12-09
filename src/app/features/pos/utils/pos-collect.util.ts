export type CollectPaymentMethod = 'cash' | 'card' | 'transfer' | 'check' | 'mixed' | 'credit';
export type PosCardKind = 'debit' | 'credit';
export type MixedPaymentType = 'cash' | 'transfer' | 'card' | 'check';
export type MixedPartId = 'cash' | 'check' | `transfer:${number}` | `card:${number}`;

export const CASH_MXN_DENOMINATIONS = [1000, 500, 200, 100, 50, 20] as const;
export const CASH_USD_DENOMINATIONS = [100, 50, 20, 10, 5, 1] as const;
export const MAX_MIXED_CARD_PAYMENTS = 8;
export const MAX_MIXED_TRANSFER_PAYMENTS = 8;

export type CashDenominationCounts = Record<string, number>;

export interface MixedCardPayment {
  amountMxn: number;
  reference: string;
  cardKind: PosCardKind | '';
}

export interface MixedTransferPayment {
  amountMxn: number;
  reference: string;
}

export interface PosCollectForm {
  paymentMethod: CollectPaymentMethod;
  amountCashMxn: number;
  amountCashUsd: number;
  usdExchangeRate: number;
  receivedCashMxn: number;
  receivedCashUsd: number;
  amountTransferMxn: number;
  transferReference: string;
  amountCardMxn: number;
  cardReference: string;
  cardKind: PosCardKind | '';
  amountCheckMxn: number;
  amountCheckUsd: number;
  /** Un cheque es de una sola moneda. */
  checkCurrency: 'MXN' | 'USD';
  checkReference: string;
  transferPayerName: string;
  transferPayerBusinessName: string;
  cardPayerName: string;
  cardPayerPhone: string;
  checkPayerName: string;
  checkPayerPhone: string;
  mixedUsesCash: boolean;
  mixedUsesTransfer: boolean;
  mixedUsesCard: boolean;
  mixedUsesCheck: boolean;
  mixedCashMxn: number;
  mixedCashUsd: number;
  mixedReceivedMxn: number;
  mixedReceivedUsd: number;
  mixedTransferPayments: MixedTransferPayment[];
  mixedCardPayments: MixedCardPayment[];
  mixedCheckMxn: number;
  mixedCheckUsd: number;
  mixedCheckCurrency: 'MXN' | 'USD';
  mixedCheckRef: string;
}

export interface CollectSalePayload {
  payment_method: CollectPaymentMethod;
  amount_cash_mxn?: number;
  amount_cash_usd?: number;
  usd_exchange_rate?: number;
  received_cash_mxn?: number;
  received_cash_usd?: number;
  amount_transfer_mxn?: number;
  transfer_reference?: string;
  transfer_payments?: Array<{ amount_mxn: number; reference: string }>;
  amount_card_mxn?: number;
  card_reference?: string;
  card_kind?: PosCardKind;
  card_payments?: Array<{ amount_mxn: number; reference?: string; card_kind?: PosCardKind }>;
  amount_check_mxn?: number;
  amount_check_usd?: number;
  check_reference?: string;
  transfer_payer_name?: string;
  transfer_payer_business_name?: string;
  card_payer_name?: string;
  card_payer_phone?: string;
  check_payer_name?: string;
  check_payer_phone?: string;
  amount_credit_mxn?: number;
  customer_id?: number | string;
  /** Persona que cobra. La terminal de caja sigue siendo la sesión. */
  collected_by_user_id?: string;
  generate_invoice?: boolean;
  stamp_environment?: 'demo' | 'production';
  /** Moneda del documento. USD solo si el pago en dólares es mayor. */
  order_currency?: 'MXN' | 'USD';
  walk_in_name?: string;
  walk_in_phone?: string;
  walk_in_rfc?: string;
  /** Desglose de billetes (para ticket/corte). El total recibido sigue en received_cash_* */
  cash_denominations?: Array<{
    currency: 'MXN' | 'USD';
    denomination: number;
    bill_count: number;
  }>;
  cash_manual_mxn?: number;
  cash_manual_usd?: number;
}

export function parseOrderTotal(total: number | string | undefined | null): number {
  const n = Number(total);
  return Number.isFinite(n) ? n : 0;
}

export function amountsMatch(orderTotal: number, paidTotal: number): boolean {
  return Math.abs(paidTotal - orderTotal) <= 0.01;
}

export function defaultCollectForm(orderTotal: number, usdExchangeRate?: number): PosCollectForm {
  return {
    paymentMethod: 'cash',
    amountCashMxn: orderTotal,
    amountCashUsd: 0,
    usdExchangeRate: usdExchangeRate ?? 0,
    receivedCashMxn: 0,
    receivedCashUsd: 0,
    amountTransferMxn: orderTotal,
    transferReference: '',
    amountCardMxn: orderTotal,
    cardReference: '',
    cardKind: '',
    amountCheckMxn: orderTotal,
    amountCheckUsd: 0,
    checkCurrency: 'MXN',
    checkReference: '',
    transferPayerName: '',
    transferPayerBusinessName: '',
    cardPayerName: '',
    cardPayerPhone: '',
    checkPayerName: '',
    checkPayerPhone: '',
    mixedUsesCash: false,
    mixedUsesTransfer: false,
    mixedUsesCard: false,
    mixedUsesCheck: false,
    mixedCashMxn: 0,
    mixedCashUsd: 0,
    mixedReceivedMxn: 0,
    mixedReceivedUsd: 0,
    mixedTransferPayments: [],
    mixedCardPayments: [],
    mixedCheckMxn: 0,
    mixedCheckUsd: 0,
    mixedCheckCurrency: 'MXN',
    mixedCheckRef: '',
  };
}

/** Dólares a 2 decimales cuyo producto con el TC queda más cerca del total en pesos. */
export function usdAmountCoveringMxn(totalMxn: number, rate: number): number {
  const fx = Number(rate) || 0;
  const total = roundMoney(Math.max(0, totalMxn));
  if (fx <= 0 || total <= 0) {
    return 0;
  }
  const raw = total / fx;
  const down = roundMoney(Math.floor((raw + 1e-8) * 100) / 100);
  const up = roundMoney(down + 0.01);
  const downGap = Math.abs(roundMoney(down * fx) - total);
  const upGap = Math.abs(roundMoney(up * fx) - total);
  return downGap <= upGap ? down : up;
}

export function cashDenomKey(currency: 'MXN' | 'USD', denomination: number): string {
  return `${currency}-${denomination}`;
}

export function sumCashDenominations(
  counts: CashDenominationCounts,
  currency: 'MXN' | 'USD',
  denominations: readonly number[]
): number {
  return denominations.reduce(
    (sum, denomination) => sum + denomination * Math.max(0, counts[cashDenomKey(currency, denomination)] ?? 0),
    0
  );
}

export function collectReceivedTotalMxn(form: PosCollectForm): number {
  const usdMxn = form.receivedCashUsd > 0 ? form.receivedCashUsd * form.usdExchangeRate : 0;
  return roundMoney(form.receivedCashMxn + usdMxn);
}

export interface CashPaymentSplit {
  amountCashMxn: number;
  amountCashUsd: number;
  changeCashMxn: number;
  changeCashUsd: number;
  covers: boolean;
}

/** Un centavo de dólar en pesos. Ahí cabe 64.26 × 16.80 = 1079.57 frente a 1079.65. */
function usdCentToleranceMxn(rate: number): number {
  const fx = Number(rate) || 0;
  if (fx <= 0) {
    return 0.01;
  }
  return Math.max(0.01, roundMoney(0.01 * fx));
}

/**
 * Pesos cubren primero. El sobrante se devuelve en la misma moneda.
 * 100 USD a 16.80 sobre 1079.65 → aplican 64.26 USD, cambio 35.74 USD.
 */
export function splitCashPayment(
  orderTotal: number,
  receivedMxn: number,
  receivedUsd: number,
  rate: number
): CashPaymentSplit {
  const total = roundMoney(Math.max(0, orderTotal));
  const mxnIn = roundMoney(Math.max(0, receivedMxn));
  const usdIn = roundMoney(Math.max(0, receivedUsd));
  const fx = Number(rate) || 0;

  const amountCashMxn = roundMoney(Math.min(mxnIn, total));
  const remainderMxn = roundMoney(total - amountCashMxn);

  let amountCashUsd = 0;
  if (remainderMxn > 0.001 && usdIn > 0 && fx > 0) {
    amountCashUsd = roundMoney(Math.min(usdIn, remainderMxn / fx));
  }

  const appliedMxn = roundMoney(amountCashMxn + (amountCashUsd > 0 && fx > 0 ? amountCashUsd * fx : 0));
  const gap = roundMoney(total - appliedMxn);

  return {
    amountCashMxn,
    amountCashUsd,
    changeCashMxn: roundMoney(Math.max(0, mxnIn - amountCashMxn)),
    changeCashUsd: roundMoney(Math.max(0, usdIn - amountCashUsd)),
    covers: gap <= usdCentToleranceMxn(amountCashUsd > 0 ? fx : 0) + 0.001,
  };
}

export function deriveCashPaymentSplit(
  orderTotal: number,
  receivedMxn: number,
  receivedUsd: number,
  rate: number
): { amountCashMxn: number; amountCashUsd: number } {
  const split = splitCashPayment(orderTotal, receivedMxn, receivedUsd, rate);
  return { amountCashMxn: split.amountCashMxn, amountCashUsd: split.amountCashUsd };
}

export function syncCashFormFromReceived(
  form: PosCollectForm,
  orderTotal: number
): Pick<PosCollectForm, 'receivedCashMxn' | 'receivedCashUsd' | 'amountCashMxn' | 'amountCashUsd'> {
  const split = deriveCashPaymentSplit(
    orderTotal,
    form.receivedCashMxn,
    form.receivedCashUsd,
    form.usdExchangeRate
  );
  return {
    receivedCashMxn: roundMoney(form.receivedCashMxn),
    receivedCashUsd: roundMoney(form.receivedCashUsd),
    amountCashMxn: split.amountCashMxn,
    amountCashUsd: split.amountCashUsd,
  };
}

export function validateCollectForm(form: PosCollectForm, orderTotal: number): string | null {
  if (orderTotal <= 0) {
    return 'El total de la orden no es válido';
  }

  if (form.paymentMethod === 'cash') {
    if (form.receivedCashMxn <= 0 && form.receivedCashUsd <= 0) {
      return 'Indica cuántos billetes entregó el cliente';
    }
    if (form.receivedCashUsd > 0 && form.usdExchangeRate <= 0) {
      return 'Ingresa tipo de cambio';
    }
    const split = splitCashPayment(
      orderTotal,
      form.receivedCashMxn,
      form.receivedCashUsd,
      form.usdExchangeRate
    );
    if (!split.covers) {
      return `El efectivo recibido no cubre ${formatMoney(orderTotal)}`;
    }
    return null;
  }

  if (form.paymentMethod === 'transfer') {
    if (!amountsMatch(orderTotal, form.amountTransferMxn)) {
      return `Los montos deben cubrir exactamente ${formatMoney(orderTotal)}`;
    }
    if (!form.transferReference.trim()) {
      return 'Ingresa referencia de transferencia';
    }
    return validatePayerContact(form);
  }

  if (form.paymentMethod === 'card') {
    if (!amountsMatch(orderTotal, form.amountCardMxn)) {
      return `Los montos deben cubrir exactamente ${formatMoney(orderTotal)}`;
    }
    if (!form.cardKind) {
      return 'Elige si la tarjeta es de débito o crédito';
    }
    return validatePayerContact(form);
  }

  if (form.paymentMethod === 'check') {
    if (form.amountCheckUsd > 0 && form.usdExchangeRate <= 0) {
      return 'Ingresa tipo de cambio';
    }
    if (form.amountCheckMxn <= 0 && form.amountCheckUsd <= 0) {
      return `Los montos deben cubrir exactamente ${formatMoney(orderTotal)}`;
    }
    const applied = checkAppliedMxn(form);
    const tolerance =
      form.amountCheckUsd > 0 ? usdCentToleranceMxn(form.usdExchangeRate) : 0.01;
    if (Math.abs(applied - orderTotal) > tolerance + 0.001) {
      return `Los montos deben cubrir exactamente ${formatMoney(orderTotal)}`;
    }
    if (!form.checkReference.trim()) {
      return 'Ingresa el número de cheque';
    }
    return validatePayerContact(form);
  }

  if (form.paymentMethod === 'credit') {
    return null;
  }

  if (form.paymentMethod === 'mixed') {
    const selected = mixedSelectedCount(form);
    if (selected < 2) {
      return 'Selecciona al menos dos formas de pago';
    }
    if (form.mixedUsesCash && form.mixedCashMxn <= 0 && form.mixedCashUsd <= 0) {
      return 'Ingresa el monto en efectivo';
    }
    if (form.mixedUsesCash && form.mixedCashUsd > 0 && form.usdExchangeRate <= 0) {
      return 'Ingresa tipo de cambio';
    }
    if (form.mixedUsesTransfer) {
      if (form.mixedTransferPayments.length === 0) {
        return 'Ingresa el monto de transferencia';
      }
      if (form.mixedTransferPayments.some((transfer) => transfer.amountMxn <= 0)) {
        return form.mixedTransferPayments.length > 1
          ? 'Ingresa el monto de cada transferencia'
          : 'Ingresa el monto de transferencia';
      }
      if (form.mixedTransferPayments.some((transfer) => !transfer.reference.trim())) {
        return form.mixedTransferPayments.length > 1
          ? 'Ingresa la referencia de cada transferencia'
          : 'Ingresa referencia de transferencia';
      }
      const repeated = duplicateMixedTransferReference(form.mixedTransferPayments);
      if (repeated) {
        return `La referencia ${repeated} está repetida en esta venta`;
      }
    }
    if (form.mixedUsesCard) {
      if (form.mixedCardPayments.length === 0) {
        return 'Ingresa el monto de tarjeta';
      }
      if (form.mixedCardPayments.some((card) => card.amountMxn <= 0)) {
        return form.mixedCardPayments.length > 1
          ? 'Ingresa el monto de cada tarjeta'
          : 'Ingresa el monto de tarjeta';
      }
      if (form.mixedCardPayments.some((card) => card.amountMxn > 0 && !card.cardKind)) {
        return 'Elige débito o crédito en cada tarjeta';
      }
    }
    if (form.mixedUsesCheck && form.mixedCheckMxn <= 0 && form.mixedCheckUsd <= 0) {
      return 'Ingresa el monto de cheque';
    }
    if (form.mixedUsesCheck && form.mixedCheckUsd > 0 && form.usdExchangeRate <= 0) {
      return 'Ingresa tipo de cambio';
    }
    const paid = mixedAppliedTotal(form);
    const usdLegs =
      (form.mixedUsesCash && form.mixedCashUsd > 0 ? 1 : 0) +
      (form.mixedUsesCheck && form.mixedCheckUsd > 0 ? 1 : 0);
    const tolerance = usdLegs > 0 ? usdCentToleranceMxn(form.usdExchangeRate) * usdLegs : 0.01;
    if (Math.abs(paid - orderTotal) > tolerance + 0.001) {
      return `Los montos deben cubrir exactamente ${formatMoney(orderTotal)}`;
    }
    if (form.mixedUsesCheck && !form.mixedCheckRef.trim()) {
      return 'Ingresa el número de cheque';
    }
    if (form.mixedUsesCash && form.mixedReceivedMxn + 0.001 < form.mixedCashMxn) {
      return 'El efectivo recibido debe cubrir el monto en efectivo';
    }
    if (form.mixedUsesCash && form.mixedReceivedUsd + 0.001 < form.mixedCashUsd) {
      return 'El efectivo en dólares recibido debe cubrir el monto en dólares';
    }
    return validatePayerContact(form);
  }

  return 'Selecciona un método de pago';
}

export function buildCashBreakdownPayload(
  counts: CashDenominationCounts,
  manualMxn: number,
  manualUsd: number
): Pick<CollectSalePayload, 'cash_denominations' | 'cash_manual_mxn' | 'cash_manual_usd'> {
  const denominations: NonNullable<CollectSalePayload['cash_denominations']> = [];

  for (const denomination of CASH_MXN_DENOMINATIONS) {
    const bill_count = Math.max(0, counts[cashDenomKey('MXN', denomination)] ?? 0);
    if (bill_count > 0) {
      denominations.push({ currency: 'MXN', denomination, bill_count });
    }
  }
  for (const denomination of CASH_USD_DENOMINATIONS) {
    const bill_count = Math.max(0, counts[cashDenomKey('USD', denomination)] ?? 0);
    if (bill_count > 0) {
      denominations.push({ currency: 'USD', denomination, bill_count });
    }
  }

  const cash_manual_mxn = roundMoney(manualMxn);
  const cash_manual_usd = roundMoney(manualUsd);

  return {
    ...(denominations.length > 0 ? { cash_denominations: denominations } : {}),
    ...(cash_manual_mxn > 0 ? { cash_manual_mxn } : {}),
    ...(cash_manual_usd > 0 ? { cash_manual_usd } : {}),
  };
}

/** Id de `customers.id` que la orden y el cobro guardan en `customer_id`. */
export function resolvePosCollectCustomerId(customer: unknown): number | string | undefined {
  if (!customer || typeof customer !== 'object') {
    return undefined;
  }
  const record = customer as Record<string, unknown>;
  const primary = numericCustomerId(record['id']);
  if (primary != null) {
    return primary;
  }
  const id = record['id'];
  if (typeof id === 'string' && id.trim()) {
    return id.trim();
  }
  return numericCustomerId(record['legacy_customer_id']);
}

function numericCustomerId(value: unknown): number | undefined {
  if (value == null || value === '') {
    return undefined;
  }
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.floor(numeric);
  }
  return undefined;
}

export function isValidCollectCustomerId(
  customerId: number | string | null | undefined
): customerId is number | string {
  if (customerId == null || customerId === '') {
    return false;
  }
  if (typeof customerId === 'number') {
    return Number.isFinite(customerId) && customerId > 0;
  }
  const numeric = Number(customerId);
  if (Number.isFinite(numeric) && numeric > 0) {
    return true;
  }
  return String(customerId).trim().length > 0;
}

function normalizeCollectCustomerId(customerId: number | string): number | string {
  if (typeof customerId === 'number') {
    return Math.floor(customerId);
  }
  const numeric = Number(customerId);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.floor(numeric);
  }
  return String(customerId).trim();
}

export function posDocumentCurrencySplit(
  form: PosCollectForm,
  orderTotal: number,
): { usdAppliedMxn: number; mxnApplied: number } {
  if (form.paymentMethod === 'mixed') {
    const usdAppliedMxn = roundMoney(mixedCashUsdInMxn(form) + mixedCheckUsdInMxn(form));
    return {
      usdAppliedMxn,
      mxnApplied: roundMoney(Math.max(0, mixedAppliedTotal(form) - usdAppliedMxn)),
    };
  }
  if (form.paymentMethod === 'check') {
    const usdAppliedMxn = mixedCheckUsdInMxn({
      ...form,
      mixedUsesCheck: true,
      mixedCheckUsd: form.amountCheckUsd,
    });
    return {
      usdAppliedMxn,
      mxnApplied: roundMoney(form.amountCheckMxn),
    };
  }
  if (form.paymentMethod !== 'cash') {
    return { usdAppliedMxn: 0, mxnApplied: roundMoney(orderTotal) };
  }
  const split = splitCashPayment(
    orderTotal,
    form.receivedCashMxn,
    form.receivedCashUsd,
    form.usdExchangeRate,
  );
  const rate = Number(form.usdExchangeRate) || 0;
  return {
    usdAppliedMxn: rate > 0 ? roundMoney(split.amountCashUsd * rate) : 0,
    mxnApplied: split.amountCashMxn,
  };
}

/** El pago aplicado en dólares, convertido a pesos, es mayor que el pago en pesos. */
export function canDocumentOrderInUsd(form: PosCollectForm, orderTotal: number): boolean {
  const split = posDocumentCurrencySplit(form, orderTotal);
  return split.usdAppliedMxn > split.mxnApplied + 0.009;
}

export function collectPhoneDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 15);
}

/** Transferencia: nombre o razón social. Tarjeta y cheque: nombre y teléfono. */
export function validatePayerContact(form: PosCollectForm): string | null {
  if (formUsesTransfer(form)) {
    if (!form.transferPayerName.trim() && !form.transferPayerBusinessName.trim()) {
      return 'Ingresa el nombre o la razón social de la transferencia';
    }
  }
  if (formUsesCard(form)) {
    if (!form.cardPayerName.trim()) {
      return 'Ingresa el nombre de quien paga con tarjeta';
    }
    if (collectPhoneDigits(form.cardPayerPhone).length < 10) {
      return 'Ingresa el teléfono de quien paga con tarjeta (10 dígitos)';
    }
  }
  if (formUsesCheck(form)) {
    if (!form.checkPayerName.trim()) {
      return 'Ingresa el nombre de quien paga con cheque';
    }
    if (collectPhoneDigits(form.checkPayerPhone).length < 10) {
      return 'Ingresa el teléfono de quien paga con cheque (10 dígitos)';
    }
  }
  return null;
}

function formUsesTransfer(form: PosCollectForm): boolean {
  return form.paymentMethod === 'transfer' || (form.paymentMethod === 'mixed' && form.mixedUsesTransfer);
}

function formUsesCard(form: PosCollectForm): boolean {
  return form.paymentMethod === 'card' || (form.paymentMethod === 'mixed' && form.mixedUsesCard);
}

function formUsesCheck(form: PosCollectForm): boolean {
  return form.paymentMethod === 'check' || (form.paymentMethod === 'mixed' && form.mixedUsesCheck);
}

export function buildCollectPayload(
  form: PosCollectForm,
  orderTotal: number,
  customerId?: number | string,
  orderCurrency: 'MXN' | 'USD' = 'MXN',
): CollectSalePayload {
  return withPayerContact(form, buildCollectPayloadBody(form, orderTotal, customerId, orderCurrency));
}

function buildCollectPayloadBody(
  form: PosCollectForm,
  orderTotal: number,
  customerId?: number | string,
  orderCurrency: 'MXN' | 'USD' = 'MXN',
): CollectSalePayload {
  const base: CollectSalePayload = {
    payment_method: form.paymentMethod,
    order_currency: orderCurrency === 'USD' ? 'USD' : 'MXN',
  };
  if (isValidCollectCustomerId(customerId)) {
    base.customer_id = normalizeCollectCustomerId(customerId);
  }

  if (form.paymentMethod === 'cash') {
    const synced = syncCashFormFromReceived(form, orderTotal);
    return {
      ...base,
      amount_cash_mxn: roundMoney(synced.amountCashMxn),
      ...(synced.amountCashUsd > 0
        ? {
            amount_cash_usd: roundMoney(synced.amountCashUsd),
            usd_exchange_rate: form.usdExchangeRate,
            received_cash_usd: roundMoney(synced.receivedCashUsd),
          }
        : {}),
      received_cash_mxn: roundMoney(synced.receivedCashMxn),
    };
  }

  if (form.paymentMethod === 'transfer') {
    return {
      ...base,
      amount_transfer_mxn: roundMoney(form.amountTransferMxn),
      transfer_reference: form.transferReference.trim(),
    };
  }

  if (form.paymentMethod === 'card') {
    const amount = roundMoney(form.amountCardMxn);
    const reference = form.cardReference.trim();
    return {
      ...base,
      amount_card_mxn: amount,
      ...(reference ? { card_reference: reference } : {}),
      ...(form.cardKind ? { card_kind: form.cardKind } : {}),
      ...(form.cardKind
        ? {
            card_payments: [
              {
                amount_mxn: amount,
                ...(reference ? { reference } : {}),
                card_kind: form.cardKind,
              },
            ],
          }
        : {}),
    };
  }

  if (form.paymentMethod === 'check') {
    const usd = roundMoney(form.amountCheckUsd);
    const mxn = roundMoney(form.amountCheckMxn);
    return {
      ...base,
      ...(mxn > 0 ? { amount_check_mxn: mxn } : {}),
      ...(usd > 0
        ? { amount_check_usd: usd, usd_exchange_rate: form.usdExchangeRate }
        : {}),
      check_reference: form.checkReference.trim(),
    };
  }

  if (form.paymentMethod === 'credit') {
    return {
      ...base,
      payment_method: 'credit',
      amount_credit_mxn: roundMoney(orderTotal),
      ...(orderCurrency === 'USD' && Number(form.usdExchangeRate) > 0
        ? { usd_exchange_rate: Number(form.usdExchangeRate) }
        : {}),
    };
  }

  const selected = mixedSelectedMethods(form);
  const cardCount = form.mixedUsesCard ? form.mixedCardPayments.length : 0;
  const transferCount = form.mixedUsesTransfer ? form.mixedTransferPayments.length : 0;
  if (selected.length === 1 && cardCount <= 1 && transferCount <= 1) {
    const method = selected[0];
    const single: PosCollectForm = { ...form, paymentMethod: method };
    if (method === 'cash') {
      single.receivedCashMxn = form.mixedReceivedMxn || form.mixedCashMxn;
      single.receivedCashUsd = form.mixedReceivedUsd || form.mixedCashUsd;
      single.usdExchangeRate = form.usdExchangeRate;
    }
    if (method === 'transfer') {
      single.amountTransferMxn = form.mixedTransferPayments[0]?.amountMxn ?? 0;
      single.transferReference = form.mixedTransferPayments[0]?.reference ?? '';
    }
    if (method === 'card') {
      single.amountCardMxn = mixedCardTotal(form);
      single.cardReference = form.mixedCardPayments[0]?.reference ?? '';
      single.cardKind = form.mixedCardPayments[0]?.cardKind || '';
    }
    if (method === 'check') {
      single.amountCheckMxn = form.mixedCheckMxn;
      single.amountCheckUsd = form.mixedCheckUsd;
      single.checkCurrency = form.mixedCheckCurrency;
      single.checkReference = form.mixedCheckRef;
      single.usdExchangeRate = form.usdExchangeRate;
    }
    return buildCollectPayloadBody(single, orderTotal, customerId, orderCurrency);
  }

  return {
    ...base,
    payment_method: 'mixed',
    ...(form.mixedUsesCash
      ? {
          amount_cash_mxn: roundMoney(form.mixedCashMxn),
          received_cash_mxn: roundMoney(form.mixedReceivedMxn),
          ...(form.mixedCashUsd > 0
            ? {
                amount_cash_usd: roundMoney(form.mixedCashUsd),
                received_cash_usd: roundMoney(form.mixedReceivedUsd),
                usd_exchange_rate: form.usdExchangeRate,
              }
            : {}),
        }
      : {}),
    ...mixedTransferPayload(form),
    ...mixedCardPayload(form),
    ...(form.mixedUsesCheck
      ? {
          ...(form.mixedCheckMxn > 0 ? { amount_check_mxn: roundMoney(form.mixedCheckMxn) } : {}),
          ...(form.mixedCheckUsd > 0
            ? {
                amount_check_usd: roundMoney(form.mixedCheckUsd),
                usd_exchange_rate: form.usdExchangeRate,
              }
            : {}),
          check_reference: form.mixedCheckRef.trim(),
        }
      : {}),
  };
}

function withPayerContact(form: PosCollectForm, payload: CollectSalePayload): CollectSalePayload {
  const transfer = (payload.amount_transfer_mxn ?? 0) > 0;
  const card = (payload.amount_card_mxn ?? 0) > 0;
  const check = (payload.amount_check_mxn ?? 0) > 0 || (payload.amount_check_usd ?? 0) > 0;
  const transferName = form.transferPayerName.trim().slice(0, 120);
  const transferBusiness = form.transferPayerBusinessName.trim().slice(0, 180);
  const cardName = form.cardPayerName.trim().slice(0, 120);
  const checkName = form.checkPayerName.trim().slice(0, 120);
  return {
    ...payload,
    ...(transfer && transferName ? { transfer_payer_name: transferName } : {}),
    ...(transfer && transferBusiness ? { transfer_payer_business_name: transferBusiness } : {}),
    ...(card && cardName ? { card_payer_name: cardName } : {}),
    ...(card ? { card_payer_phone: collectPhoneDigits(form.cardPayerPhone) } : {}),
    ...(check && checkName ? { check_payer_name: checkName } : {}),
    ...(check ? { check_payer_phone: collectPhoneDigits(form.checkPayerPhone) } : {}),
  };
}

export function emptyMixedTransferPayment(): MixedTransferPayment {
  return { amountMxn: 0, reference: '' };
}

export function transferReferenceKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function duplicateMixedTransferReference(payments: MixedTransferPayment[]): string | null {
  const seen = new Set<string>();
  for (const payment of payments) {
    const key = transferReferenceKey(payment.reference);
    if (!key) continue;
    if (seen.has(key)) return payment.reference.trim().replace(/\s+/g, ' ');
    seen.add(key);
  }
  return null;
}

export function mixedTransferTotal(form: PosCollectForm): number {
  if (!form.mixedUsesTransfer) {
    return 0;
  }
  return roundMoney(form.mixedTransferPayments.reduce((sum, transfer) => sum + transfer.amountMxn, 0));
}

function mixedTransferPayload(form: PosCollectForm): Pick<
  CollectSalePayload,
  'amount_transfer_mxn' | 'transfer_reference' | 'transfer_payments'
> {
  if (!form.mixedUsesTransfer) {
    return {};
  }
  const transfers = form.mixedTransferPayments.filter((transfer) => transfer.amountMxn > 0);
  const amount = roundMoney(transfers.reduce((sum, transfer) => sum + transfer.amountMxn, 0));
  const firstRef = transfers.find((transfer) => transfer.reference.trim())?.reference.trim();
  return {
    amount_transfer_mxn: amount,
    ...(firstRef ? { transfer_reference: firstRef } : {}),
    ...(transfers.length > 0
      ? {
          transfer_payments: transfers.map((transfer) => ({
            amount_mxn: roundMoney(transfer.amountMxn),
            reference: transfer.reference.trim(),
          })),
        }
      : {}),
  };
}

export function setMixedTransferReference(
  form: PosCollectForm,
  index: number,
  reference: string,
): PosCollectForm {
  return {
    ...form,
    mixedTransferPayments: form.mixedTransferPayments.map((transfer, transferIndex) =>
      transferIndex === index ? { ...transfer, reference } : transfer,
    ),
  };
}

export function enableMixedTransfer(form: PosCollectForm): PosCollectForm {
  if (form.mixedUsesTransfer) {
    return form;
  }
  const others =
    (form.mixedUsesCash ? 1 : 0) +
    (form.mixedUsesCard ? 1 : 0) +
    (form.mixedUsesCheck ? 1 : 0);
  const slots = others === 0 ? 2 : 1;
  return {
    ...form,
    mixedUsesTransfer: true,
    mixedTransferPayments: Array.from({ length: slots }, () => emptyMixedTransferPayment()),
  };
}

export function disableMixedTransfer(form: PosCollectForm): PosCollectForm {
  return {
    ...form,
    mixedUsesTransfer: false,
    mixedTransferPayments: [],
  };
}

export function addMixedTransferPayment(form: PosCollectForm): PosCollectForm {
  if (!form.mixedUsesTransfer || form.mixedTransferPayments.length >= MAX_MIXED_TRANSFER_PAYMENTS) {
    return form;
  }
  return {
    ...form,
    mixedTransferPayments: [...form.mixedTransferPayments, emptyMixedTransferPayment()],
  };
}

export function removeMixedTransferPayment(form: PosCollectForm, index: number): PosCollectForm {
  if (!form.mixedUsesTransfer) {
    return form;
  }
  if (form.mixedTransferPayments.length <= 1) {
    return disableMixedTransfer(form);
  }
  return {
    ...form,
    mixedTransferPayments: form.mixedTransferPayments.filter((_, transferIndex) => transferIndex !== index),
  };
}

export function emptyMixedCardPayment(): MixedCardPayment {
  return { amountMxn: 0, reference: '', cardKind: '' };
}

export function setMixedCardKind(
  form: PosCollectForm,
  index: number,
  cardKind: PosCardKind,
): PosCollectForm {
  return {
    ...form,
    mixedCardPayments: form.mixedCardPayments.map((card, cardIndex) =>
      cardIndex === index ? { ...card, cardKind } : card,
    ),
  };
}

export function mixedCardTotal(form: PosCollectForm): number {
  if (!form.mixedUsesCard) {
    return 0;
  }
  return roundMoney(form.mixedCardPayments.reduce((sum, card) => sum + card.amountMxn, 0));
}

function mixedCardPayload(form: PosCollectForm): Pick<
  CollectSalePayload,
  'amount_card_mxn' | 'card_reference' | 'card_kind' | 'card_payments'
> {
  if (!form.mixedUsesCard) {
    return {};
  }
  const cards = form.mixedCardPayments.filter((card) => card.amountMxn > 0);
  const amount = roundMoney(cards.reduce((sum, card) => sum + card.amountMxn, 0));
  const firstRef = cards.find((card) => card.reference.trim())?.reference.trim();
  const firstKind = cards[0]?.cardKind;
  return {
    amount_card_mxn: amount,
    ...(firstRef ? { card_reference: firstRef } : {}),
    ...(firstKind ? { card_kind: firstKind } : {}),
    ...(cards.length > 0
      ? {
          card_payments: cards.map((card) => ({
            amount_mxn: roundMoney(card.amountMxn),
            ...(card.reference.trim() ? { reference: card.reference.trim() } : {}),
            ...(card.cardKind ? { card_kind: card.cardKind } : {}),
          })),
        }
      : {}),
  };
}

export function mixedSelectedMethods(form: PosCollectForm): MixedPaymentType[] {
  const methods: MixedPaymentType[] = [];
  if (form.mixedUsesCash) methods.push('cash');
  if (form.mixedUsesTransfer) methods.push('transfer');
  if (form.mixedUsesCard) methods.push('card');
  if (form.mixedUsesCheck) methods.push('check');
  return methods;
}

export function mixedSelectedParts(form: PosCollectForm): MixedPartId[] {
  const parts: MixedPartId[] = [];
  if (form.mixedUsesCash) parts.push('cash');
  if (form.mixedUsesTransfer) {
    const transfers =
      form.mixedTransferPayments.length > 0
        ? form.mixedTransferPayments
        : [emptyMixedTransferPayment()];
    transfers.forEach((_, index) => parts.push(`transfer:${index}`));
  }
  if (form.mixedUsesCard) {
    const cards = form.mixedCardPayments.length > 0 ? form.mixedCardPayments : [emptyMixedCardPayment()];
    cards.forEach((_, index) => parts.push(`card:${index}`));
  }
  if (form.mixedUsesCheck) parts.push('check');
  return parts;
}

export function mixedSelectedCount(form: PosCollectForm): number {
  return mixedSelectedParts(form).length;
}

export function parseMixedTransferPart(part: MixedPartId): number | null {
  if (!part.startsWith('transfer:')) {
    return null;
  }
  const index = Number(part.slice('transfer:'.length));
  return Number.isInteger(index) && index >= 0 ? index : null;
}

export function parseMixedCardPart(part: MixedPartId): number | null {
  if (!part.startsWith('card:')) {
    return null;
  }
  const index = Number(part.slice(5));
  return Number.isInteger(index) && index >= 0 ? index : null;
}

export function mixedCashUsdInMxn(form: PosCollectForm): number {
  if (!form.mixedUsesCash || form.mixedCashUsd <= 0 || form.usdExchangeRate <= 0) {
    return 0;
  }
  return roundMoney(form.mixedCashUsd * form.usdExchangeRate);
}

export function mixedCheckUsdInMxn(form: PosCollectForm): number {
  if (!form.mixedUsesCheck || form.mixedCheckUsd <= 0 || form.usdExchangeRate <= 0) {
    return 0;
  }
  return roundMoney(form.mixedCheckUsd * form.usdExchangeRate);
}

export function mixedCheckAppliedMxn(form: PosCollectForm): number {
  if (!form.mixedUsesCheck) {
    return 0;
  }
  return roundMoney(form.mixedCheckMxn + mixedCheckUsdInMxn(form));
}

function checkAppliedMxn(form: PosCollectForm): number {
  const usdMxn =
    form.amountCheckUsd > 0 && form.usdExchangeRate > 0
      ? form.amountCheckUsd * form.usdExchangeRate
      : 0;
  return roundMoney(form.amountCheckMxn + usdMxn);
}

export function mixedCashAppliedMxn(form: PosCollectForm): number {
  if (!form.mixedUsesCash) {
    return 0;
  }
  return roundMoney(form.mixedCashMxn + mixedCashUsdInMxn(form));
}

export function mixedAmountOf(form: PosCollectForm, part: MixedPartId): number {
  if (part === 'cash') return mixedCashAppliedMxn(form);
  if (part === 'check') return mixedCheckAppliedMxn(form);
  const transferIndex = parseMixedTransferPart(part);
  if (transferIndex != null) return form.mixedTransferPayments[transferIndex]?.amountMxn ?? 0;
  const index = parseMixedCardPart(part);
  if (index == null) return 0;
  return form.mixedCardPayments[index]?.amountMxn ?? 0;
}

export function setMixedAmount(form: PosCollectForm, part: MixedPartId, amount: number): PosCollectForm {
  const next = { ...form };
  const value = roundMoney(Math.max(0, amount));
  if (part === 'cash') {
    const usdMxn = mixedCashUsdInMxn(next);
    next.mixedCashMxn = roundMoney(Math.max(0, value - usdMxn));
    if (next.mixedReceivedMxn < next.mixedCashMxn) {
      next.mixedReceivedMxn = next.mixedCashMxn;
    }
    return next;
  }
  if (part === 'check') {
    if (next.mixedCheckCurrency === 'USD') {
      next.mixedCheckMxn = 0;
      next.mixedCheckUsd = usdAmountCoveringMxn(value, next.usdExchangeRate);
      return next;
    }
    next.mixedCheckMxn = value;
    next.mixedCheckUsd = 0;
    return next;
  }
  const transferIndex = parseMixedTransferPart(part);
  if (transferIndex != null) {
    next.mixedTransferPayments = form.mixedTransferPayments.map((transfer, index) =>
      index === transferIndex ? { ...transfer, amountMxn: value } : transfer,
    );
    return next;
  }
  const index = parseMixedCardPart(part);
  if (index == null) {
    return next;
  }
  next.mixedCardPayments = form.mixedCardPayments.map((card, cardIndex) =>
    cardIndex === index ? { ...card, amountMxn: value } : card,
  );
  return next;
}

export function setMixedCardReference(
  form: PosCollectForm,
  index: number,
  reference: string,
): PosCollectForm {
  return {
    ...form,
    mixedCardPayments: form.mixedCardPayments.map((card, cardIndex) =>
      cardIndex === index ? { ...card, reference } : card,
    ),
  };
}

export function enableMixedCard(form: PosCollectForm): PosCollectForm {
  if (form.mixedUsesCard) {
    return form;
  }
  const others =
    (form.mixedUsesCash ? 1 : 0) + (form.mixedUsesTransfer ? 1 : 0) + (form.mixedUsesCheck ? 1 : 0);
  const slots = others === 0 ? 2 : 1;
  return {
    ...form,
    mixedUsesCard: true,
    mixedCardPayments: Array.from({ length: slots }, () => emptyMixedCardPayment()),
  };
}

export function disableMixedCard(form: PosCollectForm): PosCollectForm {
  return {
    ...form,
    mixedUsesCard: false,
    mixedCardPayments: [],
  };
}

export function addMixedCardPayment(form: PosCollectForm): PosCollectForm {
  if (!form.mixedUsesCard || form.mixedCardPayments.length >= MAX_MIXED_CARD_PAYMENTS) {
    return form;
  }
  return {
    ...form,
    mixedCardPayments: [...form.mixedCardPayments, emptyMixedCardPayment()],
  };
}

export function removeMixedCardPayment(form: PosCollectForm, index: number): PosCollectForm {
  if (!form.mixedUsesCard) {
    return form;
  }
  if (form.mixedCardPayments.length <= 1) {
    return disableMixedCard(form);
  }
  return {
    ...form,
    mixedCardPayments: form.mixedCardPayments.filter((_, cardIndex) => cardIndex !== index),
  };
}

export function mixedAppliedTotal(form: PosCollectForm): number {
  return roundMoney(
    mixedCashAppliedMxn(form) +
      mixedTransferTotal(form) +
      mixedCardTotal(form) +
      mixedCheckAppliedMxn(form),
  );
}

export function mixedRemainderMxn(form: PosCollectForm, orderTotal: number): number {
  const raw = roundMoney(orderTotal - mixedAppliedTotal(form));
  const usdLegs =
    (form.mixedUsesCash && form.mixedCashUsd > 0 ? 1 : 0) +
    (form.mixedUsesCheck && form.mixedCheckUsd > 0 ? 1 : 0);
  const tolerance = usdLegs > 0 ? usdCentToleranceMxn(form.usdExchangeRate) * usdLegs : 0.01;
  if (Math.abs(raw) <= tolerance + 0.001) {
    return 0;
  }
  return raw;
}

export function mixedRemainderTarget(form: PosCollectForm): MixedPartId | null {
  const selected = mixedSelectedParts(form);
  return selected.length >= 2 ? selected[selected.length - 1] : null;
}

/** Asigna al método el resto: total − suma de las demás partes. */
export function fillMixedMethodWithRemainder(
  form: PosCollectForm,
  orderTotal: number,
  part: MixedPartId,
): PosCollectForm {
  if (!mixedSelectedParts(form).includes(part)) {
    return form;
  }
  const othersSum = mixedSelectedParts(form)
    .filter((item) => item !== part)
    .reduce((sum, item) => sum + mixedAmountOf(form, item), 0);
  return setMixedAmount(form, part, roundMoney(Math.max(0, orderTotal - othersSum)));
}

/**
 * El último método marcado absorbe la diferencia.
 * Si el cajero está editando ese último método, no se pisa su valor.
 */
export function applyMixedRemainderToLast(
  form: PosCollectForm,
  orderTotal: number,
  editedPart: MixedPartId | null,
): PosCollectForm {
  const target = mixedRemainderTarget(form);
  const filled =
    !target || editedPart === target ? form : fillMixedMethodWithRemainder(form, orderTotal, target);
  return absorbMixedExcessInCash(filled, orderTotal, editedPart);
}

/**
 * Si al capturar tarjeta, transferencia o cheque la suma se pasa del total, el exceso
 * se descuenta de lo que aplica el efectivo. Lo recibido no cambia, así que la
 * diferencia sale como cambio (ej. tarjeta 350 + efectivo 20 en una orden de 360.03:
 * el efectivo aplica 10.03 y se entregan 9.97 de cambio).
 */
export function absorbMixedExcessInCash(
  form: PosCollectForm,
  orderTotal: number,
  editedPart: MixedPartId | null,
): PosCollectForm {
  if (!form.mixedUsesCash || !editedPart || editedPart === 'cash') {
    return form;
  }
  const excess = roundMoney(mixedAppliedTotal(form) - orderTotal);
  const cashMxn = form.mixedCashMxn;
  if (excess <= 0.009 || cashMxn <= 0) {
    return form;
  }
  return { ...form, mixedCashMxn: roundMoney(Math.max(0, cashMxn - excess)) };
}

export function collectAppliedTotal(form: PosCollectForm): number {
  if (form.paymentMethod === 'cash') {
    return collectReceivedTotalMxn(form);
  }
  if (form.paymentMethod === 'transfer') {
    return form.amountTransferMxn;
  }
  if (form.paymentMethod === 'card') {
    return form.amountCardMxn;
  }
  if (form.paymentMethod === 'check') {
    return checkAppliedMxn(form);
  }
  if (form.paymentMethod === 'credit') {
    return 0;
  }
  return mixedAppliedTotal(form);
}

export function collectUsdReceivedMxn(form: PosCollectForm): number {
  if (form.receivedCashUsd <= 0 || form.usdExchangeRate <= 0) {
    return 0;
  }
  return roundMoney(form.receivedCashUsd * form.usdExchangeRate);
}

export function collectChangeMxn(form: PosCollectForm, orderTotal = 0): number {
  if (form.paymentMethod === 'cash') {
    return splitCashPayment(
      orderTotal,
      form.receivedCashMxn,
      form.receivedCashUsd,
      form.usdExchangeRate
    ).changeCashMxn;
  }
  if (form.paymentMethod === 'mixed' && form.mixedUsesCash) {
    return Math.max(0, roundMoney(form.mixedReceivedMxn - form.mixedCashMxn));
  }
  return 0;
}

/** Sobrante en dólares: 100 USD − (1079.65 / 16.80) = 35.74 USD. */
export function collectChangeUsd(form: PosCollectForm, orderTotal = 0): number {
  if (form.paymentMethod === 'mixed' && form.mixedUsesCash) {
    return Math.max(0, roundMoney(form.mixedReceivedUsd - form.mixedCashUsd));
  }
  if (form.paymentMethod !== 'cash') {
    return 0;
  }
  return splitCashPayment(
    orderTotal,
    form.receivedCashMxn,
    form.receivedCashUsd,
    form.usdExchangeRate
  ).changeCashUsd;
}

/**
 * Cambio a mostrar: el sobrante real más el equivalente en la otra moneda.
 * 35.74 USD a TC 16.80 → también $600.43 MXN. El corte sigue usando el cambio físico.
 */
export function displayCashChange(
  changeMxn: number,
  changeUsd: number,
  rate: number,
): { mxn: number; usd: number } {
  const mxn = roundMoney(Math.max(0, Number(changeMxn) || 0));
  const usd = roundMoney(Math.max(0, Number(changeUsd) || 0));
  const fx = Number(rate) || 0;
  if (fx <= 0) {
    return { mxn, usd };
  }
  if (usd > 0 && mxn <= 0) {
    return { mxn: roundMoney(usd * fx), usd };
  }
  if (mxn > 0 && usd <= 0) {
    return { mxn, usd: roundMoney(mxn / fx) };
  }
  return { mxn, usd };
}

export function collectChangeDisplay(form: PosCollectForm, orderTotal = 0): { mxn: number; usd: number } {
  return displayCashChange(
    collectChangeMxn(form, orderTotal),
    collectChangeUsd(form, orderTotal),
    form.usdExchangeRate,
  );
}

export function collectCashShortfallMxn(form: PosCollectForm, orderTotal = 0): number {
  if (form.paymentMethod === 'cash') {
    return Math.max(0, roundMoney(orderTotal - collectReceivedTotalMxn(form)));
  }
  if (form.paymentMethod === 'mixed' && form.mixedUsesCash) {
    return Math.max(0, roundMoney(form.mixedCashMxn - form.mixedReceivedMxn));
  }
  return 0;
}

/** Equivalente en dólares del faltante en pesos, con el tipo de cambio del cobro. */
export function collectCashShortfallUsd(form: PosCollectForm, orderTotal = 0): number {
  const rate = Number(form.usdExchangeRate) || 0;
  if (rate <= 0) {
    return 0;
  }
  const shortfallMxn = collectCashShortfallMxn(form, orderTotal);
  if (shortfallMxn <= 0) {
    return 0;
  }
  return roundMoney(shortfallMxn / rate);
}

export function collectAppliedDelta(form: PosCollectForm, orderTotal: number): number {
  return roundMoney(collectAppliedTotal(form) - orderTotal);
}

export function splitMixedPaymentDefault(orderTotal: number): {
  mixedCashMxn: number;
  mixedTransferPayments: MixedTransferPayment[];
  mixedReceivedMxn: number;
} {
  const cash = roundMoney(orderTotal / 2);
  const transfer = roundMoney(orderTotal - cash);
  return {
    mixedCashMxn: cash,
    mixedTransferPayments: [{ amountMxn: transfer, reference: '' }],
    mixedReceivedMxn: cash,
  };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount);
}
