import { formatBRL } from '../../../shared/lib/format/currency';
import { formatDayMonth, formatMonthName } from '../../../shared/lib/format/intl';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCardProjections,
  selectMonthFixedExpenses,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { Icon } from '../../../shared/ui/icons/Icon';
import { dayDiff } from '../../../shared/ui/cardFace/faceModel';
import { t } from '../i18n';
import { selectUpcoming, type UpcomingItem } from './upcoming';

/** Quantas contas a vencer aparecem (as atrasadas aparecem todas). */
const LIMIT = 3;

/**
 * Próximos vencimentos (TELAS-01): atrasadas primeiro, em vermelho, depois o que vence,
 * com as faturas dos cartões junto. Fixas pagas no cartão ficam de fora (vêm na fatura).
 * Cada linha abre o item: a fixa em Compromissos, a fatura em Cartões.
 */
export function UpcomingList({
  margin,
  onOpenCommitments,
  onOpenCards,
}: {
  margin: MonthMargin;
  onOpenCommitments: (itemId?: string) => void;
  onOpenCards: (cardId?: string) => void;
}) {
  const fixed = useFinanceSelector(selectMonthFixedExpenses);
  const projections = useFinanceSelector(selectCardProjections);
  const monthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const all = selectUpcoming(fixed, projections, monthKey, today);
  const late = all.filter((item) => item.late);
  const next = [...late, ...all.filter((item) => !item.late).slice(0, LIMIT)];
  const more = all.length - next.length;

  const when = (item: UpcomingItem) => {
    const days = dayDiff(today, item.date);
    if (item.late) return days === -1 ? t('upcoming.lateOne') : t('upcoming.late', { days: -days });
    if (margin.tense === 'current' && days === 0) return t('upcoming.today');
    if (margin.tense === 'current' && days === 1) return t('upcoming.tomorrow');
    return item.date.slice(0, 7) === monthKey
      ? t('upcoming.day', { day: Number(item.date.slice(8, 10)) })
      : t('upcoming.date', { date: formatDayMonth(item.date) });
  };

  return (
    <section aria-labelledby="upcoming-title" className="upcoming">
      <div className="sec">
        <h3 id="upcoming-title">
          {margin.tense === 'current'
            ? t('upcoming.title')
            : t('upcoming.titleMonth', { month: formatMonthName(monthKey) })}
        </h3>
        <button type="button" className="more" onClick={() => onOpenCommitments()}>
          {more > 0 ? t('upcoming.moreCount', { count: more }) : t('upcoming.more')}
        </button>
      </div>
      <div className="list">
        {next.length === 0 ? (
          <p className="empty">{t('upcoming.empty', { last: margin.D })}</p>
        ) : (
          next.map((item) => (
            <div className={`row${item.late ? ' late' : ''}`} key={item.key}>
              <button
                type="button"
                className="row-main"
                onClick={() =>
                  item.kind === 'bill'
                    ? onOpenCards(item.targetId)
                    : onOpenCommitments(item.targetId)
                }
              >
                <span className="tile" aria-hidden="true">
                  {Number(item.date.slice(8, 10))}
                </span>
                <span className="tx">
                  <b>
                    {item.kind === 'bill' ? t('upcoming.bill', { name: item.name }) : item.name}
                  </b>
                  <span>{when(item)}</span>
                </span>
                <span className="val">{formatBRL(item.amount)}</span>
                <Icon name="chev" className="upcoming-chev" />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
