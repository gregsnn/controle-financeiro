import { formatBRL } from '../../shared/lib/format/currency';
import { useFinanceSelector } from '../../shared/state/hooks';
import { selectViewMonthMargin } from '../../shared/state/selectors';
import { PaceChip } from '../../shared/ui/pace';
import { t } from '../i18n';
import type { RouteId } from '../navigation';
import { SideLinks } from './BottomNav';
import { MonthStepper } from './MonthStepper';
import { Wordmark } from './Wordmark';

interface SideNavProps {
  current: RouteId;
  onNavigate: (id: RouteId) => void;
}

/** Menu lateral do desktop: marca, mês, destinos e o resumo do ritmo. */
export function SideNav({ current, onNavigate }: SideNavProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const showToday = margin.leftToday !== null && margin.S >= 0;
  // Mesmos rótulos do herói de Hoje para mês futuro (previsão) e passado (sobrou/faltou).
  const chipLabel =
    margin.reason === 'noRevenue'
      ? undefined
      : margin.tense === 'future'
        ? t('side.forecast')
        : margin.tense === 'past'
          ? margin.S >= 0
            ? t('side.pastOk')
            : t('side.pastOver')
          : undefined;

  return (
    <aside className="side">
      <Wordmark />
      <MonthStepper className="month-boxed" />
      <SideLinks current={current} onNavigate={onNavigate} />
      <div className={`pace ${margin.status}`}>
        <PaceChip status={margin.status} label={chipLabel} />
        {margin.reason === 'noRevenue' ? (
          <p className="pace-note">{t('side.noRevenue')}</p>
        ) : (
          <>
            <p className="pace-label">{margin.S < 0 ? t('side.overBy') : t('side.leftover')}</p>
            <p className="pace-value">{formatBRL(margin.S)}</p>
            {showToday && margin.leftToday !== null ? (
              <p className="pace-note num">
                {margin.leftToday >= 0
                  ? t('side.today', { amount: formatBRL(margin.leftToday) })
                  : t('side.todayOver', { amount: formatBRL(-margin.leftToday) })}
              </p>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
