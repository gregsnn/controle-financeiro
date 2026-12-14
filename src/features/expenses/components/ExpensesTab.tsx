import { useCallback } from 'react';
import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import { useEntityActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectFixedExpenses,
  selectMonthOverrides,
  selectMonthVariableExpenses,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { ExpensesSection } from './ExpensesSection';

/** Aba Despesas ligada ao store (fixas, variáveis do mês, overrides e cartões). */
export function ExpensesTab() {
  const fixedExpenses = useFinanceSelector(selectFixedExpenses);
  const variableExpenses = useFinanceSelector(selectMonthVariableExpenses);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const fixed = useEntityActions('fixedExpenses');
  const variable = useEntityActions('variableExpenses');
  const { setMonthFixedExpenseAmount, toggleMonthPaid } = useMonthOverridesActions();

  const toggleFixedPaid = useCallback(
    (itemId: string, paid: boolean) =>
      toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, itemId, paid),
    [toggleMonthPaid]
  );
  const toggleVariablePaid = useCallback(
    (id: string, paid: boolean) => variable.update(id, { paid }),
    [variable]
  );

  return (
    <ExpensesSection
      items={fixedExpenses}
      variableItems={variableExpenses}
      currentMonthKey={currentMonthKey}
      monthOverrides={monthOverrides}
      cardList={cards}
      onAdd={fixed.add}
      onEdit={fixed.update}
      onDelete={fixed.remove}
      onAddVariable={variable.add}
      onEditVariable={variable.update}
      onDeleteVariable={variable.remove}
      onToggleVariablePaid={toggleVariablePaid}
      onMonthFixedExpenseAmount={setMonthFixedExpenseAmount}
      onTogglePaid={toggleFixedPaid}
    />
  );
}
