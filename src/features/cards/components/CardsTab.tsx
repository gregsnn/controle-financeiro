import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectFixedExpenses,
  selectMonthCardBills,
  selectMonthInstallments,
  selectMonthVariableExpenses,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { useCardDeleteReasons } from '../hooks/useCardDeleteReasons';
import { CardBillsSection } from './CardBillsSection';

/** Faturas do mês por cartão, ligadas ao store. */
export function CardsTab() {
  const cards = useFinanceSelector(selectCards);
  const monthCardBills = useFinanceSelector(selectMonthCardBills);
  const installments = useFinanceSelector(selectMonthInstallments);
  const variableExpenses = useFinanceSelector(selectMonthVariableExpenses);
  const fixedExpenses = useFinanceSelector(selectFixedExpenses);
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const { setCardBills } = useFinanceActions();
  const { setMonthCardBill } = useMonthOverridesActions();

  const cardDeleteReasons = useCardDeleteReasons({
    cardBills: cards,
    fixedExpenses,
    monthViewVariableExpenses: variableExpenses,
    monthViewInstallments: installments,
    monthCardBills,
    currentKey: currentMonthKey,
  });
  return (
    <CardBillsSection
      cardBills={monthCardBills}
      onSetCardBill={setMonthCardBill}
      cardList={cards}
      onSetCardList={setCardBills}
      cardDeleteReasons={cardDeleteReasons}
    />
  );
}
