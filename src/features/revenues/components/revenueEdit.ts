import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { MonthOverride, Revenue } from '../../../shared/domain/types';
import { addMonths } from '../../../shared/lib/dates';
import type { EditScope } from '../../../shared/ui/crud/ScopeField';

export interface RevenueEditFields {
  name: string;
  amount: number;
  startMonth: string;
  paymentDay: number | null;
  recurring: boolean;
}

export type RevenueEditPlan =
  /** Sem efeito em meses passados: grava no próprio registro. */
  | { kind: 'inPlace'; patch: Partial<Revenue> }
  /** Só o valor mudou e a pessoa escolheu "só este mês": valor do mês. */
  | { kind: 'monthOnly'; patch: Pick<Revenue, 'name'>; amount: number }
  /** Deste mês em diante: a receita antiga termina no mês anterior e nasce uma nova. */
  | { kind: 'split'; closeOld: Pick<Revenue, 'endMonth'>; next: Revenue };

const toPatch = (fields: RevenueEditFields): Partial<Revenue> => ({
  name: fields.name,
  baseAmount: fields.amount,
  startMonth: fields.startMonth,
  paymentDay: fields.paymentDay,
  recurring: fields.recurring,
});

/** O que mudou nos campos que pesam no histórico (valor e dia). */
export function revenueEditChanges(raw: Revenue, fields: RevenueEditFields) {
  const amount = Math.abs(Number(raw.baseAmount) - fields.amount) >= 0.005;
  const schedule = (raw.paymentDay ?? null) !== fields.paymentDay;
  return { amount, schedule, any: amount || schedule };
}

/** A receita recorrente já valia antes do mês visto (editar mexeria em meses passados)? */
export function revenueHasPastMonths(raw: Revenue, monthKey: string) {
  return raw.recurring !== false && Boolean(raw.startMonth) && raw.startMonth < monthKey;
}

/**
 * Editar o valor ou o dia de uma receita nunca reescreve meses passados (como as fixas,
 * DADOS-14): "só este mês" vira valor do mês; "daqui em diante" encerra a receita no mês
 * anterior e cria a versão nova a partir do mês visto (formato compatível com backups).
 */
export function planRevenueEdit(
  raw: Revenue,
  fields: RevenueEditFields,
  monthKey: string,
  scope: EditScope,
  newId: string
): RevenueEditPlan {
  const changes = revenueEditChanges(raw, fields);
  const startChanged = fields.startMonth !== raw.startMonth;
  const recurringChanged = (raw.recurring !== false) !== fields.recurring;
  if (!changes.any || startChanged || recurringChanged || !revenueHasPastMonths(raw, monthKey)) {
    return { kind: 'inPlace', patch: toPatch(fields) };
  }
  if (scope === 'month' && !changes.schedule) {
    return { kind: 'monthOnly', patch: { name: fields.name }, amount: fields.amount };
  }
  const next: Revenue = {
    ...raw,
    ...toPatch(fields),
    id: newId,
    startMonth: monthKey,
    endMonth: raw.endMonth,
  } as Revenue;
  delete next.updatedAt;
  delete next.deletedAt;
  return { kind: 'split', closeOld: { endMonth: addMonths(monthKey, -1) }, next };
}

const REVENUE_TYPES = new Set<string>([
  OVERRIDE_TYPES.REVENUE,
  OVERRIDE_TYPES.REVENUE_AMOUNT,
  OVERRIDE_TYPES.REVENUE_PAYMENT,
]);

/**
 * Ajustes da receita antiga que passam para a nova (do mês visto em diante). O valor só
 * deste mês, no mês visto, é substituído pelo valor novo.
 */
export function revenueOverridesToMove(
  overrides: MonthOverride[],
  oldId: string,
  monthKey: string
): { move: MonthOverride[]; drop: MonthOverride[] } {
  const later = overrides.filter(
    (item) =>
      item.itemId === oldId &&
      !item.deletedAt &&
      item.monthKey >= monthKey &&
      REVENUE_TYPES.has(item.type)
  );
  const isCurrentAmount = (item: MonthOverride) =>
    item.type === OVERRIDE_TYPES.REVENUE_AMOUNT && item.monthKey === monthKey;
  return { move: later.filter((item) => !isCurrentAmount(item)), drop: later };
}
