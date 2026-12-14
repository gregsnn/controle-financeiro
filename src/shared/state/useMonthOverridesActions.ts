import { useMemo } from 'react';
import { DEFAULT_CARD_ID, OVERRIDE_TYPES } from '../domain/constants';
import { createOverrideMutations } from '../domain/overrides/facade';
import type { FixedExpense, MonthView, OverrideType } from '../domain/types';
import { getExpenseCard } from '../selectors/summarySelectors';
import type { FinanceStore } from './financeStore';
import { useFinanceStore } from './hooks';
import { selectMonthView } from './selectors';

type OverrideMutations = Pick<ReturnType<typeof createOverrideMutations>, 'setPaid'>;

export function propagateCardBillPaid(
  monthView: Pick<MonthView, 'fixedExpenses' | 'installments'>,
  overrideMutations: OverrideMutations,
  cardKey: string,
  paid: boolean
) {
  (monthView.fixedExpenses || []).forEach((expense: FixedExpense) => {
    if (getExpenseCard(expense) === cardKey) {
      overrideMutations.setPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, expense.id, paid);
    }
  });

  (monthView.installments || []).forEach((inst) => {
    const card = inst.card || DEFAULT_CARD_ID;
    if (card === cardKey) {
      overrideMutations.setPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, inst.id, paid);
    }
  });
}

export interface MonthOverrideActions {
  setMonthCardBill: (card: string, amount: number | null) => void;
  /** Valor manual da fatura num mês explícito (o do fechamento do ciclo, na tela Cartões). */
  setCardBillForMonth: (card: string, monthKey: string, amount: number | null) => void;
  setMonthFixedExpenseAmount: (fixedExpenseId: string, amount: number | null) => void;
  setMonthRevenueAmount: (revenueId: string, amount: number | null) => void;
  setMonthRevenueReceived: (revenueId: string, received: boolean) => void;
  toggleMonthPaid: (type: OverrideType, itemId: string, paid: boolean) => void;
}

/**
 * Ações de override do mês visualizado. Leem o mês e o `monthView` do store na hora
 * da chamada, então são estáveis e não fazem o componente assinar o store.
 */
export function createMonthOverrideActions(store: FinanceStore): MonthOverrideActions {
  const { upsertMonthOverride, clearMonthOverride } = store.actions;
  const mutationsFor = (monthKey: string) =>
    createOverrideMutations(monthKey, { upsertMonthOverride, clearMonthOverride });
  const mutations = () => mutationsFor(store.getState().viewMonth);

  return {
    setMonthCardBill: (card, amount) => mutations().setCardBill(card, amount),
    setCardBillForMonth: (card, monthKey, amount) =>
      mutationsFor(monthKey).setCardBill(card, amount),
    setMonthFixedExpenseAmount: (id, amount) => mutations().setFixedExpenseAmount(id, amount),
    setMonthRevenueAmount: (id, amount) => mutations().setRevenueAmount(id, amount),
    setMonthRevenueReceived: (id, received) => mutations().setRevenueReceived(id, received),
    toggleMonthPaid: (type, itemId, paid) => {
      const current = mutations();
      current.setPaid(type, itemId, paid);
      // Fatura paga/desmarcada propaga para as fixas e parcelas daquele cartão.
      if (type === OVERRIDE_TYPES.CARD_BILL_PAYMENT) {
        propagateCardBillPaid(selectMonthView(store.getState()), current, itemId, paid);
      }
    },
  };
}

export function useMonthOverridesActions(): MonthOverrideActions {
  const store = useFinanceStore();
  return useMemo(() => createMonthOverrideActions(store), [store]);
}
