import { OVERRIDE_TYPES } from '../../../../shared/domain/constants';
import type { FixedExpense, MonthOverride } from '../../../../shared/domain/types';
import { addMonths } from '../../../../shared/lib/dates';

/** A partir de quando vale a mudança de uma fixa que já existia antes do mês visto. */
export type FixedEditScope = 'month' | 'forward';

export interface FixedEditFields {
  name: string;
  amount: number;
  dueDay: number | null;
  startMonth: string;
  paymentMethod: string;
  card: string | null;
  category: string;
}

export type FixedEditPlan =
  /** Sem efeito em meses passados: grava no próprio registro. */
  | { kind: 'inPlace'; patch: FixedEditFields }
  /** Só o valor mudou e a pessoa escolheu "só este mês": override do mês. */
  | { kind: 'monthOnly'; patch: Pick<FixedEditFields, 'name' | 'category'>; amount: number }
  /** Deste mês em diante: a regra antiga termina no mês anterior e nasce uma nova. */
  | { kind: 'split'; closeOld: Pick<FixedExpense, 'endMonth'>; next: FixedExpense };

const sameCard = (a?: string | null, b?: string | null) => (a || null) === (b || null);

/** O que mudou nos campos que pesam no histórico (valor, dia, forma de pagamento). */
export function fixedEditChanges(raw: FixedExpense, fields: FixedEditFields) {
  const amount = Math.abs(Number(raw.amount) - fields.amount) >= 0.005;
  const schedule =
    (raw.dueDay ?? null) !== fields.dueDay ||
    raw.paymentMethod !== fields.paymentMethod ||
    !sameCard(raw.card, fields.card);
  return { amount, schedule, any: amount || schedule };
}

/** A fixa já valia antes do mês visto (editar mexeria em meses passados)? */
export function fixedHasPastMonths(raw: Pick<FixedExpense, 'startMonth'>, monthKey: string) {
  return Boolean(raw.startMonth) && raw.startMonth < monthKey;
}

/**
 * DADOS-14: editar valor, dia ou forma de pagamento de uma fixa nunca reescreve meses
 * passados. "Só este mês" vira valor do mês; "daqui em diante" encerra a regra no mês
 * anterior e cria a versão nova a partir do mês visto (formato compatível com backups).
 */
export function planFixedEdit(
  raw: FixedExpense,
  fields: FixedEditFields,
  monthKey: string,
  scope: FixedEditScope,
  newId: string
): FixedEditPlan {
  const changes = fixedEditChanges(raw, fields);
  const startChanged = fields.startMonth !== raw.startMonth;
  if (!changes.any || startChanged || !fixedHasPastMonths(raw, monthKey)) {
    return { kind: 'inPlace', patch: fields };
  }
  if (scope === 'month' && !changes.schedule) {
    return {
      kind: 'monthOnly',
      patch: { name: fields.name, category: fields.category },
      amount: fields.amount,
    };
  }
  const next: FixedExpense = {
    ...raw,
    ...fields,
    id: newId,
    startMonth: monthKey,
    endMonth: raw.endMonth,
  };
  delete next.updatedAt;
  delete next.deletedAt;
  return { kind: 'split', closeOld: { endMonth: addMonths(monthKey, -1) }, next };
}

/**
 * Ajustes do mês da regra antiga que passam para a nova (pagamentos do mês visto em
 * diante). O valor só deste mês, no mês visto, é substituído pelo valor novo.
 */
export function overridesToMove(
  overrides: MonthOverride[],
  oldId: string,
  monthKey: string
): { move: MonthOverride[]; drop: MonthOverride[] } {
  const later = overrides.filter(
    (item) =>
      item.itemId === oldId &&
      !item.deletedAt &&
      item.monthKey >= monthKey &&
      (item.type === OVERRIDE_TYPES.FIXED_EXPENSE ||
        item.type === OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT)
  );
  const isCurrentAmount = (item: MonthOverride) =>
    item.type === OVERRIDE_TYPES.FIXED_EXPENSE && item.monthKey === monthKey;
  return { move: later.filter((item) => !isCurrentAmount(item)), drop: later };
}
