import { formatDayMonth } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { isCardBillPaid } from '../../../shared/selectors/cardCycle';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCardProjections,
  selectMonthOverrides,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { CardFaceContent, faceStyle, hasAccent } from '../../../shared/ui/cardFace/CardFaceView';
import { faceModel } from '../../../shared/ui/cardFace/faceModel';
import { t } from '../i18n';

const dayDiff = (from: string, to: string) => {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
};

/**
 * Quando a fatura fecha, sempre em relação a hoje: ciclo de mês passado "Fechou em 20/11"
 * (não "Fecha hoje"); mês distante mostra a data em vez de "em 433 dias".
 */
export function closingText(closingDate: string | null, today: string): string {
  if (closingDate === null) return t('bills.needsClosing');
  const days = dayDiff(today, closingDate);
  if (days < 0) return t('bills.closed', { date: formatDayMonth(closingDate) });
  if (days === 0) return t('bills.closesToday');
  if (days === 1) return t('bills.closesTomorrow');
  if (days > 31) return t('bills.closesOn', { date: formatDayMonth(closingDate) });
  return t('bills.closesIn', { days });
}

/** Quantas faces a tela Hoje mostra: as mais urgentes; o resto fica em Cartões. */
const PREVIEW_COUNT = 2;

/** Faturas deste mês na tela Hoje: as faces dos cartões mais urgentes, na cor do banco. */
export function BillsPreview({ onOpenCards }: { onOpenCards: () => void }) {
  const projections = useFinanceSelector(selectCardProjections);
  const today = useFinanceSelector(selectToday);
  const viewMonth = useFinanceSelector(selectViewMonth);
  const overrides = useFinanceSelector(selectMonthOverrides);

  const faces = projections
    .map((projection, index) => ({
      projection,
      index,
      model: faceModel({
        cycle: projection.cycle,
        bill: projection.bill,
        closed: projection.closed,
        paid: isCardBillPaid(overrides, projection.card.id, projection.cycle),
        closedPaid: projection.closed
          ? isCardBillPaid(overrides, projection.card.id, projection.closed.cycle)
          : false,
        today,
        viewMonth,
      }),
    }))
    .sort((a, b) => a.model.sortDate.localeCompare(b.model.sortDate) || a.index - b.index)
    .slice(0, PREVIEW_COUNT);

  return (
    <section className="bills" aria-labelledby="bills-title">
      <div className="sec">
        <h3 id="bills-title">{t('bills.thisMonth')}</h3>
        <button type="button" className="more" onClick={onOpenCards}>
          {t('bills.more')}
        </button>
      </div>
      {faces.length === 0 ? <p className="empty">{t('bills.empty')}</p> : null}
      <div className="bills-faces">
        {faces.map(({ projection: { card }, model }) => {
          const name = normalizeCardName(card.name);
          return (
            <button
              type="button"
              key={card.id}
              className={`cface${hasAccent(card.color, card.name) ? ' has-accent' : ''}`}
              style={faceStyle(card.color, card.name)}
              onClick={onOpenCards}
            >
              <CardFaceContent name={name} model={model} level={4} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
