import { formatBRL, splitBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardBillGap } from '../../../shared/selectors/cardCycle';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { PaceChip, Ruler } from '../../../shared/ui/pace';
import { RichText } from '../../../shared/ui/RichText';
import { t } from '../i18n';
import './TodayScreen.css';

interface PaceHeroProps {
  margin: MonthMargin;
  /** Faturas informadas acima do lançado (já somadas em `margin.G`). */
  gaps?: readonly CardBillGap[];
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
export function PaceHero({
  margin,
  monthKey,
  gaps = [],
  onAddRevenue,
  onOpenCommitments,
}: PaceHeroProps) {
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
  const diff = margin.Vtoday - margin.E;
  const chipNote =
    margin.status === 'ok'
      ? t('hero.chipBelow', { amount: formatBRL(Math.max(-diff, 0)) })
      : diff > 0
        ? t('hero.chipAbove', { amount: formatBRL(diff) })
        : null;
  const cota = margin.cota ?? 0;
  const leftToday = margin.leftToday ?? 0;
  const todayOver = !overspent && leftToday < 0;
  const todayPct = cota > 0 ? Math.min(100, Math.max(0, (margin.Vday / cota) * 100)) : 100;
  const plan = margin.perDayPlan;
  const cotaNote =
    plan === null || Math.abs(cota - plan) < 0.01
      ? t('hero.cotaSame', { cota: formatBRL(cota), last: margin.D })
      : cota > plan
        ? t('hero.cotaUp', { plan: formatBRL(plan), cota: formatBRL(cota) })
        : t('hero.cotaDown', { plan: formatBRL(plan), cota: formatBRL(cota) });

  if (overspent) {
    const ahead = margin.dr - 1;
    const names = gaps.map((gap) => normalizeCardName(gap.name)).join(', ');
    const gapTotal = margin.G;
    const lastDate = `${margin.D}/${monthKey.slice(5, 7)}`;
    return (
      <section className={`hero cota ${margin.status}`} aria-label={t('screen.title')}>
        <div className="hero-state">
          <PaceChip status={margin.status} />
          {ahead > 0 ? (
            <span className="hero-note hero-ahead">
              {ahead === 1 ? t('hero.dayAhead') : t('hero.daysAhead', { days: ahead })}
            </span>
          ) : null}
        </div>
        <h2 className="lbl">{t('hero.overLabel')}</h2>
        <Amount value={Math.abs(margin.S)} />
        <p className="say">
          {gapTotal > 0 ? (
            <RichText
              text={t(gaps.length > 1 ? 'hero.gapMany' : 'hero.gapOne', {
                names,
                gap: formatBRL(gapTotal),
              })}
            />
          ) : (
            <RichText
              text={t('hero.overSpent', {
                spent: formatBRL(margin.V),
                free: formatBRL(margin.L),
              })}
            />
          )}
          {toReceive}
        </p>
        <p className="hero-foot">
          {ahead > 0 ? (
            <RichText
              text={t('hero.cutPerDay', {
                perDay: formatBRL(Math.abs(margin.S) / ahead),
                date: lastDate,
              })}
            />
          ) : (
            t('hero.overAdvice')
          )}
        </p>
      </section>
    );
  }

  return (
    <section className={`hero cota ${margin.status}`} aria-label={t('screen.title')}>
      <div className="hero-state">
        <PaceChip status={margin.status} />
        {chipNote ? <span className="hero-note">{chipNote}</span> : null}
      </div>
      <h2 className="lbl">
        {overspent
          ? t('hero.overLabel')
          : todayOver
            ? t('hero.todayOverLabel')
            : t('hero.todayLabel')}
      </h2>
      <Amount value={overspent ? margin.S : leftToday} />
      <p className="say">
        {overspent ? (
          <>
            <RichText
              text={t('hero.overSpent', {
                spent: formatBRL(margin.V),
                free: formatBRL(margin.L),
              })}
            />
            <span className="aside">{daysLeft}</span>
          </>
        ) : (
          <RichText
            text={t('hero.cotaLine', { cota: formatBRL(cota), spent: formatBRL(margin.Vday) })}
          />
        )}
        {toReceive}
      </p>
      <div className="hero-today" aria-hidden="true">
        <span style={{ width: `${overspent ? 100 : todayPct}%` }} />
      </div>
      <p className="hero-foot">{overspent ? t('hero.overAdvice') : <RichText text={cotaNote} />}</p>
    </section>
  );
}
