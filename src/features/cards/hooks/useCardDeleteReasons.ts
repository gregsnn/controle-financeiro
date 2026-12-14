import { useMemo } from 'react';
import type { CardBillItem, FixedExpense, MonthView } from '../../../shared/domain/types';
import { isMonthInRange } from '../../../shared/lib/utils';

interface UseCardDeleteReasonsParams {
  cardBills: CardBillItem[];
  fixedExpenses: FixedExpense[];
  monthViewVariableExpenses: MonthView['variableExpenses'];
  monthViewInstallments: MonthView['installments'];
  currentKey: string;
}

/**
 * O que impede excluir cada cartão: lançamentos que apontam para ele. O valor manual
 * da fatura não entra: é dado do próprio cartão e a exclusão o apaga junto.
 */
export function useCardDeleteReasons({
  cardBills,
  fixedExpenses,
  monthViewVariableExpenses,
  monthViewInstallments,
  currentKey,
}: UseCardDeleteReasonsParams): Record<string, string> {
  return useMemo(() => {
    const existingCardIds = new Set(cardBills.map((card) => card.id));
    const reasons: Record<string, string> = {};

    const allUsedCardIds = new Set<string>([
      ...fixedExpenses
        .filter(
          (item) =>
            item.paymentMethod === 'cartao' &&
            !!item.card &&
            isMonthInRange(currentKey, item.startMonth, item.endMonth)
        )
        .map((item) => item.card as string),
      ...monthViewInstallments
        .filter((item) => !!item.card && item.currentInstallment <= item.totalInstallments)
        .map((item) => item.card as string),
      ...monthViewVariableExpenses
        .filter((item) => item.paymentMethod === 'cartao' && !!item.card)
        .map((item) => item.card as string),
    ]);

    allUsedCardIds.forEach((cardId) => {
      if (!existingCardIds.has(cardId)) return;

      const labels: string[] = [];
      if (
        fixedExpenses.some(
          (item) =>
            item.paymentMethod === 'cartao' &&
            item.card === cardId &&
            isMonthInRange(currentKey, item.startMonth, item.endMonth)
        )
      ) {
        labels.push('despesas fixas');
      }
      if (
        monthViewInstallments.some(
          (item) => item.card === cardId && item.currentInstallment <= item.totalInstallments
        )
      ) {
        labels.push('parcelamentos');
      }
      if (
        monthViewVariableExpenses.some(
          (item) => item.paymentMethod === 'cartao' && item.card === cardId
        )
      ) {
        labels.push('despesas variáveis');
      }

      if (labels.length > 0) {
        reasons[cardId] = labels.join(', ');
      }
    });

    return reasons;
  }, [cardBills, fixedExpenses, monthViewVariableExpenses, monthViewInstallments, currentKey]);
}
