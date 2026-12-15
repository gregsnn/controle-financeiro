import type { MonthMargin } from '../../../shared/selectors/monthMargin';

/** Um dia com gasto acima disto × o plano do dia é pontual: não vira ritmo (DADOS-24). */
export const ONE_OFF_RATIO = 3;

export interface LeftoverProjection {
  /** Sobra prevista no fim do mês (negativa: falta). */
  amount: number;
  /** Algum dia com gasto pontual grande ficou fora do ritmo. */
  oneOff: boolean;
}

/**
 * "Se continuar assim": a sobra de hoje menos o ritmo diário dos dias de uso, repetido nos
 * dias que faltam depois de hoje. Um dia com gasto pontual grande (mais que 3× o plano do
 * dia, ex.: uma viagem) já está na sobra, mas não é repetido como se fosse todo dia.
 * Só no mês corrente; `null` nos outros.
 */
export function projectLeftover(
  margin: MonthMargin,
  daily: readonly number[]
): LeftoverProjection | null {
  if (margin.tense !== 'current' || margin.d <= 0 || margin.perDayPlan === null) return null;
  const days = daily.slice(margin.startDay - 1, margin.d);
  const limit = margin.perDayPlan * ONE_OFF_RATIO;
  let oneOff = false;
  const usual = days.reduce((sum, value) => {
    if (value > limit) {
      oneOff = true;
      return sum;
    }
    return sum + value;
  }, 0);
  const rate = usual / Math.max(margin.daysUsed, 1);
  const amount = Math.round((margin.S - rate * (margin.dr - 1)) * 100) / 100;
  return { amount, oneOff };
}
