import { useFinanceSelector } from '../../../shared/state/hooks';
import { selectViewMonth, selectViewMonthMargin } from '../../../shared/state/selectors';
import { BillsPreview } from './BillsPreview';
import { CategoryBreakdown } from './CategoryBreakdown';
import { OpenAccount } from './OpenAccount';
import { PaceHero } from './PaceHero';
import { UpcomingList } from './UpcomingList';
import './TodayScreen.css';

interface TodayScreenProps {
  onAddRevenue: () => void;
  onOpenCards: () => void;
  onOpenCommitments: () => void;
}

/** Hoje: a margem primeiro (número, frase e cor); nada de gráfico acima da dobra. */
export function TodayScreen({ onAddRevenue, onOpenCards, onOpenCommitments }: TodayScreenProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const monthKey = useFinanceSelector(selectViewMonth);

  return (
    <div className="today">
      <div className="today-main">
        <PaceHero
          margin={margin}
          monthKey={monthKey}
          onAddRevenue={onAddRevenue}
          onOpenCommitments={onOpenCommitments}
        />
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
