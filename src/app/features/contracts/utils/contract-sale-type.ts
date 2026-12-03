export type ContractSaleType = 'cash' | 'financed';

/**
 * Clasificación del contrato a partir de `sale_type` y `down_payment_financed`:
 * - cash: contado sin enganche en pagos (se paga en una sola exhibición).
 * - cash_installments: contado con enganche en pagos (sin mensualidad financiada).
 * - financing: financiado, con o sin enganche en pagos.
 */
export type ContractSaleKind = 'cash' | 'cash_installments' | 'financing';

/** @deprecated Usar ContractSaleKind. */
export type ContractSaleMark = ContractSaleKind;

export interface ContractSaleBadge {
  name: string;
  mark: string | null;
  hint: string;
  kind: ContractSaleKind;
}

type SaleContract = {
  sale_type?: string | null;
  down_payment_financed?: boolean | null;
};

export const CONTRACT_SALE_KIND_NAMES: Record<ContractSaleKind, string> = {
  cash: 'Pago de contado',
  cash_installments: 'Contado en parcialidades',
  financing: 'Financiamiento',
};

export const CONTRACT_SALE_KIND_HINTS: Record<ContractSaleKind, string> = {
  cash: 'Se paga en una sola exhibición, sin mensualidad.',
  cash_installments: 'Contado en pagos, sin financiamiento. Los pagos van en Enganche en pagos.',
  financing: 'El saldo va en mensualidades. Puede llevar enganche en pagos.',
};

export const CONTRACT_SALE_KIND_ORDER: ContractSaleKind[] = ['cash', 'cash_installments', 'financing'];

/** `sale_type` 'cash' (con o sin parcialidades). Si el dato aún no llega, se trata como financiado. */
export function isCashContract(contract: { sale_type?: string | null } | null | undefined): boolean {
  return contract?.sale_type === 'cash';
}

export function resolveContractSaleKind(contract: SaleContract | null | undefined): ContractSaleKind {
  if (!isCashContract(contract)) {
    return 'financing';
  }
  return contract?.down_payment_financed ? 'cash_installments' : 'cash';
}

export function contractSaleKindName(kind: ContractSaleKind): string {
  return CONTRACT_SALE_KIND_NAMES[kind];
}

export function contractSaleBadge(contract: SaleContract | null | undefined): ContractSaleBadge {
  const kind = resolveContractSaleKind(contract);
  return {
    kind,
    name: CONTRACT_SALE_KIND_NAMES[kind],
    mark: null,
    hint: CONTRACT_SALE_KIND_HINTS[kind],
  };
}
