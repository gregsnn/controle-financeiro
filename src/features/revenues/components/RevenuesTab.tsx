import { useEntityActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectMonthRevenueAmounts,
  selectMonthRevenues,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { RevenuesSection } from './RevenuesSection';

/** Aba Receitas: assina só receitas e overrides, então editar despesa não a re-renderiza. */
export function RevenuesTab() {
  const revenues = useFinanceSelector(selectMonthRevenues);
  const monthRevenueAmounts = useFinanceSelector(selectMonthRevenueAmounts);
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const actions = useEntityActions('revenues');
  const { setMonthRevenueAmount, setMonthRevenueReceived } = useMonthOverridesActions();

  return (
    <RevenuesSection
      items={revenues}
      currentMonthKey={currentMonthKey}
      monthRevenueAmounts={monthRevenueAmounts}
      onAdd={actions.add}
      onEdit={actions.update}
      onDelete={actions.remove}
      onMonthRevenueAmount={setMonthRevenueAmount}
      onToggleReceived={setMonthRevenueReceived}
    />
  );
}
