import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectViewMonth,
  selectViewMonthDailySpend,
  selectViewMonthMargin,
} from '../../../shared/state/selectors';
import { BillsPreview } from './BillsPreview';
import { CategoryBreakdown } from './CategoryBreakdown';
import { MonthMap } from './MonthMap';
import { OpenAccount } from './OpenAccount';
import { PaceHero } from './PaceHero';
import { UpcomingList } from './UpcomingList';
import './TodayScreen.css';

interface TodayScreenProps {
  onAddRevenue: () => void;
  onOpenCards: () => void;
  onOpenCommitments: () => void;
}

/** Hoje: a cota do dia primeiro (número, frase e cor), depois o mapa do mês e a conta. */
export function TodayScreen({ onAddRevenue, onOpenCards, onOpenCommitments }: TodayScreenProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const monthKey = useFinanceSelector(selectViewMonth);
  const daily = useFinanceSelector(selectViewMonthDailySpend);
  const showMap = margin.tense !== 'future' && margin.perDayPlan !== null;

  return (
    <div className="today">
      <div className="today-main">
        <PaceHero
          margin={margin}
          monthKey={monthKey}
          onAddRevenue={onAddRevenue}
          onOpenCommitments={onOpenCommitments}
        />
        {showMap && margin.perDayPlan !== null ? (
          <MonthMap daily={daily} plan={margin.perDayPlan} day={margin.d} />
        ) : null}
        <OpenAccount margin={margin} />
      </div>
      <div className="today-side">
        <BillsPreview onOpenCards={onOpenCards} />
        <UpcomingList margin={margin} onOpenCommitments={onOpenCommitments} />
        <CategoryBreakdown />
      </div>
    </div>
  );
}
