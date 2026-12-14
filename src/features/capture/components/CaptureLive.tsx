import { formatBRL } from '../../../shared/lib/format/currency';
import { simulateSpend, type MonthMargin } from '../../../shared/selectors/monthMargin';
import type { CaptureDraft } from '../engine/types';
import { t } from '../i18n';

/**
 * Margem antes e depois do gasto que está sendo digitado, para o impacto ao vivo. Só
 * vale para um gasto variável de hoje no mês corrente: parcelas, receitas e datas em
 * outro dia mostram o impacto só depois de salvar.
 */
export function liveImpact(
  draft: CaptureDraft | null,
  margin: MonthMargin,
  today: string
): { before: MonthMargin; after: MonthMargin; amount: number } | null {
  if (!draft || draft.intent !== 'variableExpense') return null;
  if (margin.tense !== 'current' || margin.reason !== 'normal' || margin.cota === null) return null;
  const amount = Number(draft.fields.amount || 0);
  if (!(amount > 0)) return null;
  const date = draft.fields.date ? String(draft.fields.date) : today;
  if (date !== today) return null;
  return { before: margin, after: simulateSpend(margin, amount), amount };
}

interface CaptureLiveProps {
  before: MonthMargin;
  after: MonthMargin;
}

/** Cota dos dias depois de hoje: a de hoje já começou e não muda com um gasto novo. */
const nextCota = (margin: MonthMargin) =>
  margin.dr > 1 ? Math.max(margin.S, 0) / (margin.dr - 1) : null;

const signed = (value: number) => (value < 0 ? `− ${formatBRL(-value)}` : formatBRL(value));

/** "Se você salvar": sobra de hoje, cota diária e livre do mês já com o gasto digitado. */
export function CaptureLive({ before, after }: CaptureLiveProps) {
  const changed = before.status !== after.status;
  const chip = changed
    ? t('live.change', { from: t(`state.${before.status}`), to: t(`state.${after.status}`) })
    : t(`state.${after.status}`);
  const leftToday = after.leftToday ?? 0;
  const next = nextCota(after);
  const nextBefore = nextCota(before);
  const phrase =
    after.S < 0
      ? t('live.passMonth', { amount: formatBRL(-after.S) })
      : leftToday < 0
        ? t('live.passToday', { amount: formatBRL(-leftToday), days: Math.max(after.dr - 1, 0) })
        : t('live.fits');

  return (
    <section className={`live ${after.status}`} aria-labelledby="live-title">
      <div className="live-head">
        <h3 id="live-title">{t('live.title')}</h3>
        <span className="live-chip">{chip}</span>
      </div>
      <p className="live-k">{t('live.today')}</p>
      <p className="live-big">
        <s>
          <span className="sr-only">{t('live.was')}</span>
          {signed(before.leftToday ?? 0)}
        </s>
        <b>{signed(leftToday)}</b>
      </p>
      <dl className="live-grid">
        {next !== null && nextBefore !== null ? (
          <div>
            <dt>{t('live.cota')}</dt>
            <dd>
              {formatBRL(nextBefore)} → {formatBRL(next)}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{t('live.free')}</dt>
          <dd>{signed(after.S)}</dd>
        </div>
      </dl>
      <p className="live-say">{phrase}</p>
    </section>
  );
}
