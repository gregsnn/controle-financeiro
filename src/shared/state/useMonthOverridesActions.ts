import { useMemo } from 'react';
import { DEFAULT_CARD_ID, OVERRIDE_TYPES } from '../domain/constants';
import { createOverrideMutations } from '../domain/overrides/facade';
import type { FixedExpense, MonthView, OverrideType } from '../domain/types';
import {
  cycleBillMonth,
  projectCardBill,
  selectCardCycle,
  selectPayableCycle,
  type OpenCycle,
} from '../selectors/cardCycle';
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
  /**
   * Valor manual da fatura do ciclo que o cartão mostra (captura "fatura nubank 1500"):
   * grava no mês do fechamento do ciclo, como o cadastro na tela Cartões, e não no mês visto.
   */
  setShownCardBill: (card: string, amount: number | null) => void;
  /**
   * Marca a fatura de um ciclo como paga, no mês do fechamento, e propaga para as fixas
   * (no mês do vencimento de cada uma) e parcelas que estão nessa fatura.
   */
  setCardBillPaidForCycle: (card: string, cycle: OpenCycle, paid: boolean) => void;
  /** Igual, para a fatura a pagar agora (a fechada no mês, ou a do ciclo mostrado). */
  setPayableCardBillPaid: (card: string, paid: boolean) => void;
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

  const payableCycle = (cardId: string) => {
    const { data, viewMonth, today } = store.getState();
    const card = data.cards.find((item) => item.id === cardId);
    return card ? selectPayableCycle(card, viewMonth, today) : null;
  };

  const setCardBillPaidForCycle = (cardId: string, cycle: OpenCycle, paid: boolean) => {
    const { data } = store.getState();
    const card = data.cards.find((item) => item.id === cardId) ?? { id: cardId, name: cardId };
    const billMonth = cycleBillMonth(cycle);
    mutationsFor(billMonth).setPaid(OVERRIDE_TYPES.CARD_BILL_PAYMENT, cardId, paid);
    projectCardBill(card, cycle, data).items.forEach((item) => {
      if (item.kind === 'fixed') {
        mutationsFor((item.date ?? billMonth).slice(0, 7)).setPaid(
          OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT,
          item.id,
          paid
        );
      } else if (item.kind === 'installment') {
        mutationsFor(billMonth).setPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, item.id, paid);
      }
    });
  };

  return {
    setMonthCardBill: (card, amount) => mutations().setCardBill(card, amount),
    setCardBillForMonth: (card, monthKey, amount) =>
      mutationsFor(monthKey).setCardBill(card, amount),
    setShownCardBill: (card, amount) => {
      const { data, viewMonth, today } = store.getState();
      const stored = data.cards.find((item) => item.id === card);
      const month = stored ? cycleBillMonth(selectCardCycle(stored, viewMonth, today)) : viewMonth;
      mutationsFor(month).setCardBill(card, amount);
    },
    setCardBillPaidForCycle,
    setPayableCardBillPaid: (card, paid) => {
      const cycle = payableCycle(card);
      if (cycle) setCardBillPaidForCycle(card, cycle, paid);
      else mutations().setPaid(OVERRIDE_TYPES.CARD_BILL_PAYMENT, card, paid);
    },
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
