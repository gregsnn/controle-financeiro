import { formatDayMonth, formatMonthName } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCardProjections,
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

/**
 * Faturas na tela Hoje: as faces dos cartões mais urgentes, na cor do banco. Cada face abre
 * Cartões com aquela fatura aberta; os cartões que não cabem aparecem como "+1 cartão"
 * (TELAS-12, DADOS-42), para a soma não parecer diferente da de Cartões.
 */
export function BillsPreview({ onOpenCards }: { onOpenCards: (cardId?: string) => void }) {
  const projections = useFinanceSelector(selectCardProjections);
  const today = useFinanceSelector(selectToday);
  const viewMonth = useFinanceSelector(selectViewMonth);

  const sorted = projections
    .map((projection, index) => ({
      projection,
      index,
      model: faceModel({
        cycle: projection.cycle,
        bill: projection.bill,
        status: projection.status,
        earlier: projection.earlier,
        today,
        viewMonth,
      }),
    }))
    .sort((a, b) => a.model.sortDate.localeCompare(b.model.sortDate) || a.index - b.index);
  const faces = sorted.slice(0, PREVIEW_COUNT);
  const hidden = sorted.length - faces.length;

  return (
    <section className="bills" aria-labelledby="bills-title">
      <div className="sec">
        <h3 id="bills-title">
          {/* TELAS-05: fora do mês atual, o bloco diz de qual mês são as faturas. */}
          {viewMonth === today.slice(0, 7)
            ? t('bills.thisMonth')
            : t('bills.ofMonth', { month: formatMonthName(viewMonth) })}
        </h3>
        <button type="button" className="more" onClick={() => onOpenCards()}>
          {hidden > 0
            ? t('bills.someOf', { shown: faces.length, count: sorted.length })
            : t('bills.more')}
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
              onClick={() => onOpenCards(card.id)}
            >
              <CardFaceContent name={name} model={model} level={4} opens="right" />
            </button>
          );
        })}
      </div>
      {hidden > 0 ? (
        <button type="button" className="bills-hidden" onClick={() => onOpenCards()}>
          {hidden === 1 ? t('bills.hiddenOne') : t('bills.hidden', { count: hidden })}
          {' · '}
          {sorted
            .slice(PREVIEW_COUNT)
            .map(({ projection }) => normalizeCardName(projection.card.name))
            .join(', ')}
        </button>
      ) : null}
    </section>
  );
}
