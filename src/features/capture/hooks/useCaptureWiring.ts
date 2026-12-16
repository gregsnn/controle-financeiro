import { useMemo } from 'react';
import { ALLOWED_PAYMENT_METHODS, OVERRIDE_TYPES } from '../../../shared/domain/constants';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useEntityActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthFixedExpenses,
  selectMonthInstallments,
  selectMonthRevenues,
  selectPayableBills,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { billLabel, billShownValue } from '../../../shared/ui/cardFace/faceModel';
import { CATEGORIES, VARIABLE_CATEGORIES } from '../../../shared/ui/constants';

/** Gasto do dia a dia (mercado, transporte...) e as categorias das fixas. */
const CAPTURE_CATEGORIES = { ...CATEGORIES, ...VARIABLE_CATEGORIES };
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
  const payable = useFinanceSelector(selectPayableBills);
  const variable = useEntityActions('variableExpenses');
  const fixed = useEntityActions('fixedExpenses');
  const installment = useEntityActions('installments');
  const revenue = useEntityActions('revenues');
  const {
    setShownCardBill,
    setPayableCardBillPaid,
    setMonthRevenueReceived,
    setMonthRevenueAmount,
    setMonthFixedExpenseAmount,
    toggleMonthPaid,
  } = useMonthOverridesActions();

  const captureContext = useMemo<CaptureContext>(
    () => ({
      currentMonthKey,
      today,
      cards,
      categories: CAPTURE_CATEGORIES,
      paymentMethods: [...ALLOWED_PAYMENT_METHODS],
      paymentTargets: [
        ...cards.map((card) => {
          const bill = payable[card.id];
          const open = bill?.status.state === 'open';
          return {
            id: card.id,
            label: normalizeCardName(card.name),
            type: 'cardBill' as const,
            ...(bill
              ? {
                  amount: billShownValue(bill.status),
                  detail: billLabel(bill.cycle, bill.status),
                  done: bill.status.state === 'paid',
                  open,
                  closesDay: bill.cycle.closingDate
                    ? Number(bill.cycle.closingDate.slice(8, 10))
                    : undefined,
                }
              : {}),
          };
        }),
        ...fixedExpenses.map((item) => {
          const card =
            item.paymentMethod === 'cartao' && item.card
              ? cards.find((entry) => entry.id === item.card)
              : undefined;
          return {
            id: item.id,
            label: item.name,
            type: 'fixedExpense' as const,
            amount: Number(item.amount || 0),
            done: item.paid,
            ...(card ? { cardName: normalizeCardName(card.name) } : {}),
          };
        }),
        ...installments.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'installment' as const,
          amount: Number(item.installmentValue || 0),
          done: item.paid,
        })),
        ...revenues.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'revenue' as const,
          amount: Number(item.amount || 0),
          done: item.received,
        })),
      ],
    }),
    [currentMonthKey, today, cards, fixedExpenses, installments, revenues, payable]
  );

  const executorActions = useMemo<CaptureExecutorActions>(
    () => ({
      addVariableExpense: variable.add,
      addFixedExpense: fixed.add,
      addInstallment: installment.add,
      addRevenue: revenue.add,
      // Fatura informada vai para o mês do fechamento do ciclo (como o cadastro do cartão),
      // e "fatura paga" marca a fatura a pagar agora, não o mês visto.
      setMonthCardBill: setShownCardBill,
      setCardBillPaid: setPayableCardBillPaid,
      setFixedExpensePaid: (itemId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, itemId, paid),
      setInstallmentPaid: (itemId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, itemId, paid),
      setRevenueReceived: setMonthRevenueReceived,
      setRevenueMonthAmount: setMonthRevenueAmount,
      setFixedExpenseMonthAmount: setMonthFixedExpenseAmount,
    }),
    [
      variable,
      fixed,
      installment,
      revenue,
      setShownCardBill,
      setPayableCardBillPaid,
      setMonthRevenueReceived,
      setMonthRevenueAmount,
      setMonthFixedExpenseAmount,
      toggleMonthPaid,
    ]
  );

  return { captureContext, executorActions };
}
