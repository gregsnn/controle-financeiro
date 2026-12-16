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

/**
 * Por dia a partir de amanhã: o `Q` da margem, o mesmo número da confirmação e do Hoje
 * (DADOS-20). O de hoje já começou e não muda com um gasto novo.
 */
const nextCota = (margin: MonthMargin) => margin.Q;

const signed = (value: number) => (value < 0 ? `− ${formatBRL(-value)}` : formatBRL(value));

/** "Se você salvar": sobra de hoje (antes e depois), quanto da cota o gasto usa e a cota que fica. */
export function CaptureLive({ before, after }: CaptureLiveProps) {
  const changed = before.status !== after.status;
  const chip = changed
    ? t('live.change', { from: t(`state.${before.status}`), to: t(`state.${after.status}`) })
    : null;
  const leftToday = after.leftToday ?? 0;
  const next = nextCota(after);
  const nextBefore = nextCota(before);
  const phrase =
    after.S < 0
      ? t('live.passMonth', { amount: formatBRL(-after.S) })
      : leftToday < 0
        ? t('live.passToday', { amount: formatBRL(-leftToday), days: Math.max(after.dr - 1, 0) })
        : t('live.fits');
  // Barra da cota de hoje: o que já foi hoje e o gasto novo, cada um com a sua cor.
  const cota = before.cota ?? 0;
  const usedBefore = Math.max(cota - (before.leftToday ?? 0), 0);
  const amount = Math.max((before.leftToday ?? 0) - leftToday, 0);
  const pct = (value: number) => (cota > 0 ? Math.min(100, (value / cota) * 100) : 0);
  const usedPct = cota > 0 ? pct(usedBefore) : 0;
  const newPct = cota > 0 ? Math.min(100 - usedPct, pct(amount)) : 100;
  const share = cota > 0 ? Math.round(((usedBefore + amount) / cota) * 100) : null;

  return (
    <section className={`live ${after.status}`} aria-labelledby="live-title">
      <div className="live-head">
        <h3 id="live-title">{t('live.title')}</h3>
        {chip ? <span className="live-chip">{chip}</span> : null}
      </div>
      <div className="live-row">
        <span>{t('live.today')}</span>
        <span className="num">
          <s>
            <span className="sr-only">{t('live.was')}</span>
            {signed(before.leftToday ?? 0)}
          </s>{' '}
          <b>{signed(leftToday)}</b>
        </span>
      </div>
      <span
        className="live-bar"
        role="img"
        aria-label={share === null ? t('live.barNone') : t('live.bar', { percent: share })}
      >
        <span className="used" style={{ width: `${usedPct}%` }} />
        <span className="new" style={{ width: `${newPct}%` }} />
      </span>
      {after.S < 0 || next === null ? (
        <div className="live-row">
          <span>{after.S < 0 ? t('live.short') : t('live.free')}</span>
          <b className="num">{formatBRL(Math.abs(after.S))}</b>
        </div>
      ) : (
        <div className="live-row">
          <span>{t('live.cota')}</span>
          <span className="num">
            {nextBefore !== null && Math.abs(nextBefore - next) >= 0.005 ? (
              <>
                <s>
                  <span className="sr-only">{t('live.was')}</span>
                  {formatBRL(nextBefore)}
                </s>{' '}
              </>
            ) : null}
            <b>{formatBRL(next)}</b>
          </span>
        </div>
      )}
      <p className="live-say">{phrase}</p>
    </section>
  );
}
