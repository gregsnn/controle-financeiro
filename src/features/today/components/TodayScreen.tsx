import { formatMonthName, formatWeekdayDate } from '../../../shared/lib/format/intl';
import { dayReference, usesTodayReference } from '../../../shared/selectors/monthMargin';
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
import { projectLeftover } from './projection';
import { UpcomingList } from './UpcomingList';
import './TodayScreen.css';

interface TodayScreenProps {
  onAddRevenue: () => void;
  /** Abre Cartões; com `cardId`, já com a fatura daquele cartão aberta. */
  onOpenCards: (cardId?: string) => void;
  /** Abre Compromissos; com `itemId`, já com aquela fixa aberta. */
  onOpenCommitments: (itemId?: string) => void;
  /** Abre o "Anotar gasto" (para anotar os gastos de antes do app, DADOS-33). */
  onOpenCapture?: () => void;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Título da tela (TELAS-05 / USO-04): no mês corrente, o dia de hoje; em outro mês, o mês
 * visto, "fechado" ou "previsão". Visível no celular (curto) e no computador.
 */
function screenTitle(tense: 'past' | 'current' | 'future', monthKey: string, today: string) {
  if (tense !== 'current') {
    const month = `${capitalize(formatMonthName(monthKey))} de ${monthKey.slice(0, 4)}`;
    const text = t(tense === 'past' ? 'screen.titlePast' : 'screen.titleFuture', { month });
    return { long: text, short: text };
  }
  const long = t('screen.titleDate', {
    date: formatWeekdayDate(today).toLowerCase().replace('-feira', ''),
  });
  const weekday = formatWeekdayDate(today).slice(0, 3).toLowerCase();
  const short = t('screen.titleShort', {
    weekday,
    date: `${today.slice(8, 10)}/${today.slice(5, 7)}`,
  });
  return { long, short };
}

/** Hoje: a cota do dia primeiro (número, frase e cor), depois o mapa do mês e a conta. */
export function TodayScreen({
  onAddRevenue,
  onOpenCards,
  onOpenCommitments,
  onOpenCapture,
}: TodayScreenProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const monthKey = useFinanceSelector(selectViewMonth);
  const daily = useFinanceSelector(selectViewMonthDailySpend);
  const gaps = useFinanceSelector(selectViewMonthBillGaps);
  const today = useFinanceSelector(selectToday);
  const showMap = margin.tense !== 'future' && margin.perDayPlan !== null;
  // Quanto sobra no fim do mês se continuar assim (só no mês corrente; DADOS-24).
  const projection = projectLeftover(margin, daily);
  const title = screenTitle(margin.tense, monthKey, today);

  return (
    <div className="today">
      <h2 className="today-title">
        <span className="today-title-long">{title.long}</span>
        <span className="today-title-short" aria-hidden="true">
          {title.short}
        </span>
      </h2>
      <div className="today-main">
        <PaceHero
          margin={margin}
          monthKey={monthKey}
          gaps={gaps}
          onAddRevenue={onAddRevenue}
          onOpenCommitments={() => onOpenCommitments()}
          onOpenCapture={onOpenCapture}
        />
        {showMap && margin.perDayPlan !== null ? (
          <MonthMap
            daily={daily}
            plan={margin.perDayPlan}
            day={margin.d}
            todayRef={usesTodayReference(margin, margin.d) ? dayReference(margin, margin.d) : null}
            projection={projection}
          />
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
