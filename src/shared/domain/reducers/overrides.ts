import { matchOverride } from '../overrides/repository';
import type { MonthOverride, OverrideType } from '../types';

export interface OverrideIdentity {
  type: OverrideType;
  itemId: string;
  monthKey: string;
}

export interface UpsertOverrideParams extends OverrideIdentity {
  amount?: number;
  name?: string;
  hidden?: boolean;
  paid?: boolean;
}

type OverrideField = 'amount' | 'name' | 'hidden' | 'paid';

/** Campos que cada tipo de override pode gravar; o resto é descartado. */
export const OVERRIDE_FIELDS: Record<OverrideType, readonly OverrideField[]> = {
  fixedExpense: ['amount', 'name', 'hidden'],
  revenue: ['amount', 'name', 'hidden'],
  fixedExpensePayment: ['paid'],
  revenuePayment: ['paid'],
  installmentPayment: ['paid'],
  // `amount` no pagamento da fatura: quanto foi pago (DADOS-17); o que entrar depois fica em aberto.
  cardBillPayment: ['paid', 'amount'],
  revenueAmount: ['amount'],
  cardBillAmount: ['amount'],
};

function pickOverrideFields(params: UpsertOverrideParams): Partial<MonthOverride> {
  const allowed = OVERRIDE_FIELDS[params.type] ?? [];
  const cleaned: Partial<MonthOverride> = {};
  if (allowed.includes('amount') && params.amount !== undefined) {
    cleaned.amount = Number(params.amount);
  }
  if (allowed.includes('name') && params.name !== undefined) cleaned.name = params.name;
  if (allowed.includes('hidden') && params.hidden !== undefined) cleaned.hidden = params.hidden;
  if (allowed.includes('paid') && typeof params.paid === 'boolean') cleaned.paid = params.paid;
  return cleaned;
}

/** Devolve o override criado ou atualizado para `params` (puro; id vem de `createId`). */
export function buildOverride(
  overrides: MonthOverride[],
  params: UpsertOverrideParams,
  createId: () => string
): MonthOverride {
  const { type, itemId, monthKey } = params;
  const cleaned = pickOverrideFields(params);
  const existing = overrides.find((override) =>
    matchOverride(override, { type, itemId, monthKey })
  );
  if (existing) return { ...existing, ...cleaned };
  return { id: createId(), type, itemId, monthKey, ...cleaned };
}

/** Overrides que casam com a identidade (para limpar). */
export function findMatchingOverrides(
  overrides: MonthOverride[],
  identity: Partial<OverrideIdentity>
): MonthOverride[] {
  return overrides.filter((override) => matchOverride(override, identity));
}
