import type { ReactNode } from 'react';
import { formatBRL, splitBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardBillGap } from '../../../shared/selectors/cardCycle';
import { shownStatus, todayOver, type MonthMargin } from '../../../shared/selectors/monthMargin';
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
  /** Abre o "Anotar gasto": no mês de início, para anotar o que já foi gasto (DADOS-33). */
  onOpenCapture?: () => void;
}

/** Número herói: R$ inteiro grande, centavos pequenos; negativo com "−" visível. */
export function Amount({ value, tone }: { value: number; tone?: 'over' }) {
  const { integer, cents } = splitBRL(value);
  return (
    <p className={`amount${tone ? ` ${tone}` : ''}`}>
      <span className="sr-only">{formatBRL(value)}</span>
      {value < 0 ? <small aria-hidden="true">−</small> : null}
      <small aria-hidden="true">R$</small>
      <span aria-hidden="true">{integer}</span>
      <sup aria-hidden="true">,{cents}</sup>
    </p>
  );
}

/**
 * "R$ X a menos/a mais que o previsto até hoje". Nada nos 2 primeiros dias do mês (DADOS-41:
 * o piso de 3 dias vale só para o status) e nada de "a menos" no mês em que a pessoa começou
 * a anotar, porque os dias antes do app não são economia (DADOS-33).
 */
function chipNoteOf(margin: MonthMargin): string | null {
  if (margin.d < 3 || Math.abs(margin.diff) < 0.01) return null;
  if (margin.diff < 0 && margin.startDay > 1) return null;
  return margin.diff < 0
    ? t('hero.chipBelow', { amount: formatBRL(-margin.diff) })
    : t('hero.chipAbove', { amount: formatBRL(margin.diff) });
}

/** Frase do "por dia a partir de amanhã" (o mesmo `Q` da prévia e da confirmação, DADOS-20). */
function perDayNoteOf(margin: MonthMargin): string {
  const perDay = margin.Q ?? 0;
  const plan = margin.perDayPlan;
  if (plan === null || Math.abs(perDay - plan) < 0.01) {
    return t('hero.perDaySame', { perDay: formatBRL(perDay), last: margin.D });
  }
  return perDay > plan
    ? t('hero.perDayUp', { plan: formatBRL(plan), perDay: formatBRL(perDay) })
    : t('hero.perDayDown', { plan: formatBRL(plan), perDay: formatBRL(perDay) });
}

/**
 * Herói de ritmo: chip de estado (ícone + texto), quanto pode gastar hoje, quanto por dia
 * e a régua. Cobre os estados do mês corrente e os casos de borda da spec.
 */
export function PaceHero({
  margin,
  monthKey,
  gaps = [],
  onAddRevenue,
  onOpenCommitments,
  onOpenCapture,
}: PaceHeroProps) {
  const month = formatMonthName(monthKey);
  const toReceive =
    margin.toReceive > 0 ? (
      <span className="aside">
        {margin.tense === 'current' && margin.leftTodayReceived !== null && margin.S >= 0
          ? margin.leftTodayReceived > 0
            ? t('hero.toReceiveToday', {
                amount: formatBRL(margin.toReceive),
                today: formatBRL(margin.leftTodayReceived),
              })
            : t('hero.toReceiveNone', { amount: formatBRL(margin.toReceive) })
          : t('hero.toReceive', { amount: formatBRL(margin.toReceive) })}
      </span>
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
    // DADOS-34: o número grande é o mesmo do menu lateral e da conta (o que falta no mês);
    // o texto separa as duas partes.
    const short = Math.max(-margin.S, 0);
    return (
      <section className="hero over" aria-label={t('screen.title')}>
        <PaceChip status="over" label={t('hero.negativeChip')} />
        <h2 className="lbl">{t('hero.negativeLabel')}</h2>
        <Amount value={short} tone="over" />
        <p className="say">
          <RichText
            text={t(margin.V + margin.G > 0 ? 'hero.negativeText' : 'hero.negativeTextNoSpend', {
              amount: formatBRL(Math.abs(margin.L)),
              short: formatBRL(short),
            })}
          />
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
            text={t(ok ? 'hero.pastOk' : 'hero.pastOver', {
              amount: formatBRL(Math.abs(margin.S)),
              month,
            })}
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
    const short = margin.S < 0;
    return (
      <section className="hero" aria-label={t('screen.title')}>
        <PaceChip status="neutral" label={t('hero.futureChip')} />
        <h2 className="lbl">
          {t(short ? 'hero.futureShortLabel' : 'hero.futureLabel', { month })}
        </h2>
        {/* Mesma sobra da conta e do menu lateral: gastos já lançados no mês saem dela. */}
        <Amount value={Math.abs(margin.S)} tone={short ? 'over' : undefined} />
        <p className="say">
          {short ? null : (
            <RichText text={t('hero.futureText', { perDay: formatBRL(margin.Q ?? 0) })} />
          )}
          {toReceive}
        </p>
      </section>
    );
  }

  const overspent = margin.S < 0;
  const ahead = margin.dr - 1;

  if (overspent) {
    const names = gaps.map((gap) => normalizeCardName(gap.name)).join(', ');
    const gapTotal = margin.G;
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
          {/* DADOS-24: a sobra negativa já supõe gasto zero até o fim do mês; cortar o que
              vier não devolve nada. Diz quanto falta e onde mexer. */}
          {ahead > 0 ? (
            <RichText
              text={t('hero.shortAdvice', {
                amount: formatBRL(-margin.S),
                last: margin.D,
              })}
            />
          ) : (
            t('hero.overAdvice')
          )}
        </p>
      </section>
    );
  }

  const cota = margin.cota ?? 0;
  const leftToday = margin.leftToday ?? 0;
  const lastDay = ahead <= 0;
  // DADOS-28: hoje passou do que podia: cor, selo e número negativo mudam juntos (o menu
  // lateral usa o mesmo `shownStatus`). O "a menos que o previsto" sai para não contradizer.
  const passedToday = todayOver(margin);
  const tone = shownStatus(margin);
  const chipNote = passedToday && margin.diff < 0 ? null : chipNoteOf(margin);
  const todayPct = cota > 0 ? Math.min(100, Math.max(0, (margin.Vday / cota) * 100)) : 100;
  const firstMonth = margin.startDay > 1;
  const spentLine = t(passedToday ? 'hero.todayOverLine' : 'hero.todayLine', {
    cota: formatBRL(cota),
    spent: formatBRL(margin.Vday),
  });

  let foot: ReactNode;
  if (lastDay) {
    foot = t('hero.lastDayFoot');
  } else if (firstMonth) {
    foot = (
      <>
        <RichText
          text={t('hero.firstMonth', { day: margin.startDay, perDay: formatBRL(margin.Q ?? 0) })}
        />
        {onOpenCapture ? (
          <button type="button" className="btn btn-ghost hero-cta" onClick={onOpenCapture}>
            {t('hero.firstMonthAction')}
          </button>
        ) : null}
      </>
    );
  } else if (passedToday) {
    foot = (
      <RichText text={t('hero.tomorrow', { perDay: formatBRL(margin.Q ?? 0), last: margin.D })} />
    );
  } else {
    foot = <RichText text={perDayNoteOf(margin)} />;
  }

  return (
    <section className={`hero cota ${tone}`} aria-label={t('screen.title')}>
      <div className="hero-state">
        <PaceChip status={tone} label={passedToday ? t('hero.todayOverChip') : undefined} />
        {chipNote ? <span className="hero-note">{chipNote}</span> : null}
      </div>
      <h2 className="lbl">
        {lastDay
          ? t('hero.lastDayLabel')
          : passedToday
            ? t('hero.todayOverLabel')
            : t('hero.todayLabel')}
      </h2>
      <Amount value={leftToday} tone={passedToday ? 'over' : undefined} />
      <p className="say">
        <RichText
          text={lastDay ? t('hero.lastDayLine', { spent: formatBRL(margin.Vday) }) : spentLine}
        />
        {toReceive}
      </p>
      <div className="hero-today" aria-hidden="true">
        <span style={{ width: `${todayPct}%` }} />
      </div>
      <div className="hero-foot">{foot}</div>
    </section>
  );
}
