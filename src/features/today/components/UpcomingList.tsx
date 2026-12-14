import { formatBRL } from '../../../shared/lib/format/currency';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { useFinanceSelector } from '../../../shared/state/hooks';
import { selectMonthFixedExpenses } from '../../../shared/state/selectors';
import { t } from '../i18n';

const LIMIT = 3;

/** Próximos vencimentos: fixas ainda não pagas, a partir de hoje. */
export function UpcomingList({
  margin,
  onOpenCommitments,
}: {
  margin: MonthMargin;
  onOpenCommitments: () => void;
}) {
  const fixed = useFinanceSelector(selectMonthFixedExpenses);
  const fromDay = margin.tense === 'current' ? margin.d : 1;
  // Dia 31 em fevereiro vence no último dia do mês (como a fatura do cartão faz).
  const dueOf = (item: { dueDay?: number | null }) => Math.min(item.dueDay ?? 0, margin.D);
  const next = fixed
    .filter((item) => !item.paid && dueOf(item) >= fromDay)
    .sort((a, b) => dueOf(a) - dueOf(b))
    .slice(0, LIMIT);

  const when = (day: number) => {
    if (margin.tense === 'current' && day === margin.d) return t('upcoming.today');
    if (margin.tense === 'current' && day === margin.d + 1) return t('upcoming.tomorrow');
    return t('upcoming.day', { day });
  };

  return (
    <section aria-labelledby="upcoming-title">
      <div className="sec">
        <h3 id="upcoming-title">{t('upcoming.title')}</h3>
        <button type="button" className="more" onClick={onOpenCommitments}>
          {t('upcoming.more')}
        </button>
      </div>
      <div className="list">
        {next.length === 0 ? (
          <p className="empty">{t('upcoming.empty', { last: margin.D })}</p>
        ) : (
          next.map((item) => (
            <div className="row" key={item.id}>
              <span className="tile" aria-hidden="true">
                {dueOf(item)}
              </span>
              <span className="tx">
                <b>{item.name}</b>
                <span>{when(dueOf(item))}</span>
              </span>
              <span className="val">{formatBRL(item.amount)}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
