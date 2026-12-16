import { OVERRIDE_TYPES } from '../constants';
import type { MonthOverride, OverrideType } from '../types';
import { filterByMonthAndType, toAmountRecord } from './repository';

// Re-export for usage in selectors
export { filterByMonthAndType, toAmountRecord };

interface OverrideActions {
  upsertMonthOverride: (params: {
    type: OverrideType;
    itemId: string;
    monthKey: string;
    amount?: number;
    paid?: boolean;
  }) => void;
  clearMonthOverride: (params: { type: OverrideType; itemId: string; monthKey: string }) => void;
}

export function getMonthRevenueAmounts(monthOverrides: MonthOverride[], monthKey: string) {
  return toAmountRecord(
    filterByMonthAndType(monthOverrides, monthKey, OVERRIDE_TYPES.REVENUE_AMOUNT),
    true
  );
}

export function createOverrideMutations(currentKey: string, actions: OverrideActions) {
  const setAmount = (type: OverrideType, itemId: string, amount: number | null) => {
    if (amount === null) {
      actions.clearMonthOverride({ type, itemId, monthKey: currentKey });
      return;
    }
    actions.upsertMonthOverride({ type, itemId, monthKey: currentKey, amount });
  };

  const setPaid = (type: OverrideType, itemId: string, paid: boolean) => {
    if (!paid) {
      actions.clearMonthOverride({ type, itemId, monthKey: currentKey });
      return;
    }
    actions.upsertMonthOverride({ type, itemId, monthKey: currentKey, paid: true });
  };

  return {
    setFixedExpenseAmount: (fixedExpenseId: string, amount: number | null) =>
      setAmount(OVERRIDE_TYPES.FIXED_EXPENSE, fixedExpenseId, amount),
    setCardBill: (card: string, amount: number | null) =>
      setAmount(OVERRIDE_TYPES.CARD_BILL_AMOUNT, card, amount),
    setRevenueAmount: (revenueId: string, amount: number | null) =>
      setAmount(OVERRIDE_TYPES.REVENUE_AMOUNT, revenueId, amount),
    setRevenueReceived: (revenueId: string, received: boolean) =>
      actions.upsertMonthOverride({
        type: OVERRIDE_TYPES.REVENUE_PAYMENT,
        itemId: revenueId,
        monthKey: currentKey,
        paid: received,
      }),
    setPaid,
  };
}
