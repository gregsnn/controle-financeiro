import { formatBRL } from '../../../shared/lib/format/currency';
import { initials } from '../../../shared/lib/format/labels';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useFinanceSelector } from '../../../shared/state/hooks';
import { selectCardProjections, selectToday } from '../../../shared/state/selectors';
import { t } from '../i18n';

const dayDiff = (from: string, to: string) => {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
};

export function closingText(closingDate: string | null, today: string): string {
  if (closingDate === null) return t('bills.needsClosing');
  const days = dayDiff(today, closingDate);
  if (days <= 0) return t('bills.closesToday');
  if (days === 1) return t('bills.closesTomorrow');
  return t('bills.closesIn', { days });
}

/** Faturas projetadas na tela Hoje: só o já lançado no ciclo, rotulado. */
export function BillsPreview({ onOpenCards }: { onOpenCards: () => void }) {
  const projections = useFinanceSelector(selectCardProjections);
  const today = useFinanceSelector(selectToday);

  return (
    <section aria-labelledby="bills-title">
      <div className="sec">
        <h3 id="bills-title">{t('bills.title')}</h3>
        <button type="button" className="more" onClick={onOpenCards}>
          {t('bills.more')}
        </button>
      </div>
      <div className="list">
        {projections.length === 0 ? <p className="empty">{t('bills.empty')}</p> : null}
        {projections.map(({ card, cycle, bill }) => {
          const name = normalizeCardName(card.name);
          return (
            <div className="row" key={card.id}>
              <span className="tile" aria-hidden="true">
                {initials(name)}
              </span>
              <span className="tx">
                <b>{name}</b>
                <span>
                  {t('bills.launched', { status: closingText(cycle.closingDate, today) })}
                </span>
              </span>
              <span className="val">{formatBRL(bill.launched)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
