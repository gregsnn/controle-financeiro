import { useMemo } from 'react';
import type {
  CardBillItem,
  FixedExpense,
  Installment,
  VariableExpense,
} from '../../../shared/domain/types';
import { addMonths } from '../../../shared/lib/dates';
import { t } from '../i18n';

interface UseCardDeleteReasonsParams {
  cardBills: CardBillItem[];
  /** Todos os registros, não só os do mês visto: excluir o cartão vale para todos os meses. */
  fixedExpenses: FixedExpense[];
  variableExpenses: VariableExpense[];
  installments: Installment[];
  /** Mês de hoje: fixas encerradas e parcelamentos quitados antes dele não bloqueiam. */
  currentKey: string;
}

const alive = (item: { deletedAt?: string | null; active?: boolean }) =>
  !item.deletedAt && item.active !== false;

/** Último mês com parcela do parcelamento. */
const lastInstallmentMonth = (item: Installment) =>
  addMonths(
    item.startMonth,
    Number(item.totalInstallments || 1) - Number(item.currentInstallment || 1)
  );

/**
 * O que impede excluir cada cartão: lançamentos que apontam para ele em qualquer mês.
 * Olhar só o mês visto deixava excluir o cartão num mês vazio e os lançamentos dos
 * outros meses ficavam órfãos. O valor manual da fatura não entra: é dado do próprio
 * cartão e a exclusão o apaga junto.
 */
export function useCardDeleteReasons({
  cardBills,
  fixedExpenses,
  variableExpenses,
  installments,
  currentKey,
}: UseCardDeleteReasonsParams): Record<string, string> {
  return useMemo(() => {
    const reasons: Record<string, string> = {};

    cardBills.forEach(({ id }) => {
      const labels: string[] = [];
      if (
        fixedExpenses.some(
          (item) =>
            alive(item) &&
            item.paymentMethod === 'cartao' &&
            item.card === id &&
            (!item.endMonth || item.endMonth >= currentKey)
        )
      ) {
        labels.push(t('delete.reasonFixed'));
      }
      if (
        installments.some(
          (item) =>
            alive(item) &&
            item.card === id &&
            !!item.startMonth &&
            lastInstallmentMonth(item) >= currentKey &&
            (!item.closedAt || item.closedAt >= currentKey)
        )
      ) {
        labels.push(t('delete.reasonInstallments'));
      }
      if (
        variableExpenses.some(
          (item) => !item.deletedAt && item.paymentMethod === 'cartao' && item.card === id
        )
      ) {
        labels.push(t('delete.reasonVariable'));
      }
      if (labels.length > 0) {
        reasons[id] =
          labels.length === 1
            ? labels[0]
            : `${labels.slice(0, -1).join(', ')}${t('delete.reasonAnd')}${labels[labels.length - 1]}`;
      }
    });

    return reasons;
  }, [cardBills, fixedExpenses, variableExpenses, installments, currentKey]);
}
