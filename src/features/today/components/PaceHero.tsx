import { formatBRL, splitBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { PaceChip, Ruler } from '../../../shared/ui/pace';
import { RichText } from '../../../shared/ui/RichText';
import { t } from '../i18n';
import './TodayScreen.css';

interface PaceHeroProps {
  margin: MonthMargin;
  monthKey: string;
  onAddRevenue: () => void;
  onOpenCommitments: () => void;
}

/** Número herói: R$ inteiro grande, centavos pequenos. */
export function Amount({ value, tone }: { value: number; tone?: 'over' }) {
  const { integer, cents } = splitBRL(value);
  return (
    <p className={`amount${tone ? ` ${tone}` : ''}`}>
      <span className="sr-only">{formatBRL(value)}</span>
      <small aria-hidden="true">R$</small>
      <span aria-hidden="true">{integer}</span>
      <sup aria-hidden="true">,{cents}</sup>
    </p>
  );
}

/**
 * Herói de ritmo: chip de estado (ícone + texto), quanto sobra, quanto por dia e a
 * régua. Cobre os quatro estados do mês corrente e os casos de borda da spec.
 */
export function PaceHero({ margin, monthKey, onAddRevenue, onOpenCommitments }: PaceHeroProps) {
  const month = formatMonthName(monthKey);
  const toReceive =
    margin.toReceive > 0 ? (
      <span className="aside">{t('hero.toReceive', { amount: formatBRL(margin.toReceive) })}</span>
    ) : null;

  if (margin.reason === 'noRevenue') {
    return (
      <section className="hero" aria-label={t('screen.title')}>
        <PaceChip status="neutral" />
        <h2 className="hero-title">{t('hero.noRevenueTitle', { month })}</h2>
        <p className="say">{t('hero.noRevenueText', { last: margin.D })}</p>
        <button type="button" className="btn btn-primary btn-block hero-cta" onClick={onAddRevenue}>
          {t('hero.addRevenue')}
        </button>
      </section>
    );
  }

  if (margin.reason === 'negativeBase') {
    return (
      <section className="hero over" aria-label={t('screen.title')}>
        <PaceChip status="over" label={t('hero.negativeChip')} />
        <h2 className="lbl">{t('hero.negativeLabel')}</h2>
        <Amount value={margin.L} tone="over" />
        <p className="say">
          <RichText text={t('hero.negativeText', { amount: formatBRL(margin.L) })} />
          {toReceive}
        </p>
        <button type="button" className="btn btn-ghost hero-cta" onClick={onOpenCommitments}>
          {t('hero.negativeAction')}
        </button>
      </section>
    );
  }

  if (margin.tense === 'past') {
    const ok = margin.S >= 0;
    return (
      <section className={`hero ${margin.status}`} aria-label={t('screen.title')}>
        <PaceChip
          status={margin.status}
          label={ok ? t('hero.pastChipOk') : t('hero.pastChipOver')}
        />
        <h2 className="lbl">{t('hero.pastLabel', { month })}</h2>
        <Amount value={margin.S} tone={ok ? undefined : 'over'} />
        <p className="say">
          <RichText
            text={t(ok ? 'hero.pastOk' : 'hero.pastOver', { amount: formatBRL(margin.S), month })}
          />
        </p>
        <Ruler
          V={margin.V}
          L={margin.L}
          E={margin.E}
          day={null}
          D={margin.D}
          status={margin.status}
        />
      </section>
    );
  }

  if (margin.tense === 'future') {
    return (
      <section className="hero" aria-label={t('screen.title')}>
        <PaceChip status="neutral" label={t('hero.futureChip')} />
        <h2 className="lbl">{t('hero.futureLabel', { month })}</h2>
        {/* Mesma sobra da conta e do menu lateral: gastos já lançados no mês saem dela. */}
        <Amount value={margin.S} tone={margin.S < 0 ? 'over' : undefined} />
        <p className="say">
          <RichText text={t('hero.futureText', { perDay: formatBRL(margin.Q) })} />
          {toReceive}
        </p>
      </section>
    );
  }

  const overspent = margin.S < 0;
  const daysLeft = margin.dr > 1 ? t('hero.daysLeft', { days: margin.dr - 1 }) : t('hero.lastDay');

  return (
    <section className={`hero ${margin.status}`} aria-label={t('screen.title')}>
      <PaceChip status={margin.status} />
      <h2 className="lbl">{overspent ? t('hero.overLabel') : t('hero.leftoverLabel')}</h2>
      <Amount value={margin.S} tone={overspent ? 'over' : undefined} />
      <p className="say">
        {overspent ? (
          <>
            <RichText text={t('hero.over', { amount: formatBRL(margin.S) })} />
            <span className="aside">{daysLeft}</span>
          </>
        ) : (
          <>
            <RichText text={t('hero.perDay', { perDay: formatBRL(margin.Q), last: margin.D })} />
            {margin.status === 'warn' && margin.perDayPlan !== null ? (
              <span className="aside">
                {t('hero.plan', { plan: formatBRL(margin.perDayPlan) })}
              </span>
            ) : null}
            {margin.status === 'over' ? (
              <span className="aside">
                {t('hero.paceOver', { diff: formatBRL(margin.Vtoday - margin.E) })}
              </span>
            ) : null}
          </>
        )}
        {toReceive}
      </p>
      <Ruler
        V={margin.Vtoday}
        L={margin.L}
        E={margin.E}
        day={margin.d}
        D={margin.D}
        status={margin.status}
      />
    </section>
  );
}
