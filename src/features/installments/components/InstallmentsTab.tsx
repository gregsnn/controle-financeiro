import { useCallback } from 'react';
import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import { useEntityActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthInstallments,
  selectMonthOverrides,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { InstallmentsSection } from './InstallmentsSection';

/** Parcelamentos do mês, ligados ao store. */
export function InstallmentsTab() {
  const installments = useFinanceSelector(selectMonthInstallments);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const actions = useEntityActions('installments');
  const { toggleMonthPaid } = useMonthOverridesActions();
  const togglePaid = useCallback(
    (itemId: string, paid: boolean) =>
      toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, itemId, paid),
    [toggleMonthPaid]
  );

  return (
    <InstallmentsSection
      items={installments}
      currentMonthKey={currentMonthKey}
      monthOverrides={monthOverrides}
      cardList={cards}
      onAdd={actions.add}
      onEdit={actions.update}
      onDelete={actions.remove}
      onTogglePaid={togglePaid}
    />
  );
}
