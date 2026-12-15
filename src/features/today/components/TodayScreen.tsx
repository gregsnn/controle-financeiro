import { formatWeekdayDate } from '../../../shared/lib/format/intl';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectToday,
  selectViewMonth,
  selectViewMonthBillGaps,
  selectViewMonthDailySpend,
  selectViewMonthMargin,
} from '../../../shared/state/selectors';
import { t } from '../i18n';
import { BillsPreview } from './BillsPreview';
import { CategoryBreakdown } from './CategoryBreakdown';
import { MonthMap } from './MonthMap';
import { OpenAccount } from './OpenAccount';
import { PaceHero } from './PaceHero';
import { UpcomingList } from './UpcomingList';
import './TodayScreen.css';

interface TodayScreenProps {
  onAddRevenue: () => void;
  /** Abre Cartões; com `cardId`, já com a fatura daquele cartão aberta. */
  onOpenCards: (cardId?: string) => void;
  /** Abre Compromissos; com `itemId`, já com aquela fixa aberta. */
  onOpenCommitments: (itemId?: string) => void;
}

/** Hoje: a cota do dia primeiro (número, frase e cor), depois o mapa do mês e a conta. */
export function TodayScreen({ onAddRevenue, onOpenCards, onOpenCommitments }: TodayScreenProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const monthKey = useFinanceSelector(selectViewMonth);
  const daily = useFinanceSelector(selectViewMonthDailySpend);
  const gaps = useFinanceSelector(selectViewMonthBillGaps);
  const today = useFinanceSelector(selectToday);
  const showMap = margin.tense !== 'future' && margin.perDayPlan !== null;
  // Onde o mês fecha mantido o ritmo dos gastos até hoje (só no mês corrente).
  const projection =
    margin.tense === 'current' && margin.d > 0
      ? margin.S - (margin.Vtoday / margin.d) * (margin.dr - 1)
      : null;

  return (
    <div className="today">
      <h2 className="today-title">
        {t('screen.titleDate', {
          date: formatWeekdayDate(today).toLowerCase().replace('-feira', ''),
        })}
      </h2>
      <div className="today-main">
        <PaceHero
          margin={margin}
          monthKey={monthKey}
          gaps={gaps}
          onAddRevenue={onAddRevenue}
          onOpenCommitments={() => onOpenCommitments()}
        />
        {showMap && margin.perDayPlan !== null ? (
          <MonthMap daily={daily} plan={margin.perDayPlan} day={margin.d} projection={projection} />
        ) : null}
      </div>
      <div className="today-side">
        <BillsPreview onOpenCards={onOpenCards} />
        <OpenAccount margin={margin} gaps={gaps} />
      </div>
      {/* No computador fica sob o Mapa do mês, para as duas colunas terem a mesma altura. */}
      <div className="today-extra">
        <UpcomingList
          margin={margin}
          onOpenCommitments={onOpenCommitments}
          onOpenCards={onOpenCards}
        />
        <CategoryBreakdown />
      </div>
    </div>
  );
}
