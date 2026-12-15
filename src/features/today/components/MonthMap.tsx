import { formatBRL } from '../../../shared/lib/format/currency';
import { dayLevel, type DayLevel } from '../../../shared/selectors/monthMargin';
import { t } from '../i18n';
import type { LeftoverProjection } from './projection';

interface MonthMapProps {
  /** Gasto variável de cada dia (índice 0 = dia 1). */
  daily: readonly number[];
  /** Plano do dia (`L / D`): a régua dos dias que já passaram e a linha tracejada. */
  plan: number;
  /** Dia de hoje; dias depois dele ainda não chegaram. `D` no mês fechado. */
  day: number;
  /**
   * Régua de hoje: o que dava para gastar hoje (a mesma de Lançamentos, DADOS-21).
   * `null` fora do mês corrente.
   */
  todayRef?: number | null;
  /** Sobra prevista no fim do mês; `null` quando não se aplica. */
  projection?: LeftoverProjection | null;
}

const signedBRL = (value: number) => `${value < 0 ? '−' : ''}${formatBRL(Math.abs(value))}`;

/**
 * Mapa do mês: uma barra por dia na cor da régua do dia (dentro, quase no limite, acima),
 * a linha tracejada do plano e, no mês corrente, quanto sobra no fim do mês se continuar
 * assim.
 */
export function MonthMap({ daily, plan, day, todayRef = null, projection = null }: MonthMapProps) {
  const D = daily.length;
  const past = daily.slice(0, day);
  const isToday = (n: number) => todayRef !== null && n === day;
  const levelFor = (value: number, n: number): DayLevel =>
    dayLevel(value, isToday(n) ? (todayRef ?? plan) : plan);
  const counts = { ok: 0, near: 0, over: 0 };
  past.forEach((value, index) => {
    counts[levelFor(value, index + 1)] += 1;
  });
  const top = Math.max(plan, ...past) * 1.08 || 1;
  const lineAt = `${(plan / top) * 100}%`;
  // DADOS-27: só os dias que passaram da régua contam como "acima".
  const summary =
    counts.over === 1
      ? t('map.overOne')
      : counts.over > 1
        ? t('map.over', { days: counts.over })
        : t('map.none');

  return (
    <section className="map" aria-labelledby="map-title">
      <div className="map-head">
        <h3 id="map-title">{t('map.title')}</h3>
        {projection !== null ? (
          <span
            className={`map-count${projection.amount < 0 ? ' over' : ''}`}
            title={projection.oneOff ? t('map.projectionOneOff') : undefined}
          >
            {projection.amount < 0
              ? t('map.projectionShort', { amount: formatBRL(-projection.amount) })
              : t('map.projectionLeft', { amount: formatBRL(projection.amount) })}
          </span>
        ) : (
          <span className={`map-count${counts.over > 0 ? ' over' : ''}`}>{summary}</span>
        )}
      </div>
      <div
        className="map-bars"
        role="img"
        aria-label={
          t('map.labelColors', {
            ok: counts.ok,
            near: counts.near,
            over: counts.over,
            plan: formatBRL(plan),
          }) +
          (todayRef !== null ? t('map.labelToday', { amount: formatBRL(todayRef) }) : '') +
          (projection?.oneOff ? ` ${t('map.projectionOneOff')}` : '')
        }
      >
        <span className="map-line" style={{ bottom: lineAt }} />
        {daily.map((value, index) => {
          const n = index + 1;
          const future = n > day;
          const cls = future ? 'future' : levelFor(value, n);
          const height = future ? 4 : Math.max(value > 0 ? 4 : 2, (value / top) * 100);
          return (
            <span
              key={n}
              className={`map-bar ${cls}${n === day && day < D ? ' today' : ''}`}
              style={{ height: future ? `${height}px` : `${height}%` }}
            />
          );
        })}
      </div>
      <ul className="map-legend" aria-hidden="true">
        <li>
          <span className="sw ok" />
          {t('map.inPlan')}
        </li>
        <li>
          <span className="sw near" />
          {t('map.near')}
        </li>
        <li>
          <span className="sw over" />
          {t('map.overLegend')}
        </li>
        <li>
          <span className="sw line" />
          {t('map.planLegend', { plan: formatBRL(plan) })}
        </li>
        {todayRef !== null ? (
          <li>{t('map.todayLegend', { amount: signedBRL(todayRef) })}</li>
        ) : null}
      </ul>
    </section>
  );
}
