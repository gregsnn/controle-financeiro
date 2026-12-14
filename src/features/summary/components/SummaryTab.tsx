import { useMemo } from 'react';
import type { PieMode } from '../../../shared/domain/constants';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthCardBills,
  selectMonthOverrides,
  selectMonthView,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { useCharts } from '../charts/useCharts';
import { SummaryDashboard } from './SummaryDashboard';

interface SummaryTabProps {
  pieMode: PieMode;
  setPieMode: (mode: PieMode) => void;
  onOpenCards: () => void;
}

/** Aba Resumo ligada ao store (assina só as fatias que exibe). */
export function SummaryTab({ pieMode, setPieMode, onOpenCards }: SummaryTabProps) {
  const monthView = useFinanceSelector(selectMonthView);
  const monthCardBills = useFinanceSelector(selectMonthCardBills);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const { toggleMonthPaid } = useMonthOverridesActions();
  const { pieChartRef, barChartRef } = useCharts(monthView, pieMode, 'resumo');
  const cardList = useMemo(
    () => cards.map((card) => ({ key: card.id, label: normalizeCardName(card.name) })),
    [cards]
  );

  return (
    <SummaryDashboard
      monthView={monthView}
      monthCardBills={monthCardBills}
      monthOverrides={monthOverrides}
      currentMonthKey={currentMonthKey}
      pieMode={pieMode}
      setPieMode={setPieMode}
      pieChartRef={pieChartRef}
      barChartRef={barChartRef}
      onToggleMonthPaid={toggleMonthPaid}
      cardList={cardList}
      onOpenCards={onOpenCards}
    />
  );
}
