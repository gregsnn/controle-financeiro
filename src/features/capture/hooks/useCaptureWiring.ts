import { useMemo } from 'react';
import { ALLOWED_PAYMENT_METHODS, OVERRIDE_TYPES } from '../../../shared/domain/constants';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useEntityActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthFixedExpenses,
  selectMonthInstallments,
  selectMonthRevenues,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { CATEGORIES } from '../../../shared/ui/constants';
import type { CaptureExecutorActions } from '../engine/executor';
import type { CaptureContext } from '../engine/types';

/** Liga o motor de captura ao store: contexto do mês visto e ações de gravação. */
export function useCaptureWiring(): {
  captureContext: CaptureContext;
  executorActions: CaptureExecutorActions;
} {
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const cards = useFinanceSelector(selectCards);
  const fixedExpenses = useFinanceSelector(selectMonthFixedExpenses);
  const installments = useFinanceSelector(selectMonthInstallments);
  const revenues = useFinanceSelector(selectMonthRevenues);
  const variable = useEntityActions('variableExpenses');
  const fixed = useEntityActions('fixedExpenses');
  const installment = useEntityActions('installments');
  const revenue = useEntityActions('revenues');
  const { setMonthCardBill, setMonthRevenueReceived, toggleMonthPaid } = useMonthOverridesActions();

  const captureContext = useMemo<CaptureContext>(
    () => ({
      currentMonthKey,
      today,
      cards,
      categories: CATEGORIES,
      paymentMethods: [...ALLOWED_PAYMENT_METHODS],
      paymentTargets: [
        ...cards.map((card) => ({
          id: card.id,
          label: normalizeCardName(card.name),
          type: 'cardBill' as const,
        })),
        ...fixedExpenses.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'fixedExpense' as const,
        })),
        ...installments.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'installment' as const,
        })),
        ...revenues.map((item) => ({ id: item.id, label: item.name, type: 'revenue' as const })),
      ],
    }),
    [currentMonthKey, today, cards, fixedExpenses, installments, revenues]
  );

  const executorActions = useMemo<CaptureExecutorActions>(
    () => ({
      addVariableExpense: variable.add,
      addFixedExpense: fixed.add,
      addInstallment: installment.add,
      addRevenue: revenue.add,
      setMonthCardBill,
      setCardBillPaid: (cardId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.CARD_BILL_PAYMENT, cardId, paid),
      setFixedExpensePaid: (itemId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, itemId, paid),
      setInstallmentPaid: (itemId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, itemId, paid),
      setRevenueReceived: setMonthRevenueReceived,
    }),
    [
      variable,
      fixed,
      installment,
      revenue,
      setMonthCardBill,
      setMonthRevenueReceived,
      toggleMonthPaid,
    ]
  );

  return { captureContext, executorActions };
}
