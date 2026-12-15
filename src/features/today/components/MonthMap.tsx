import { formatBRL } from '../../../shared/lib/format/currency';
import { t } from '../i18n';

interface MonthMapProps {
  /** Gasto variável de cada dia (índice 0 = dia 1). */
  daily: readonly number[];
  /** Plano por dia (`L / D`). */
  plan: number;
  /** Dia de hoje; dias depois dele ainda não chegaram. `D` no mês fechado. */
  day: number;
  /** Sobra projetada no fim do mês, mantido o ritmo; `null` quando não se aplica. */
  projection?: number | null;
}

/** Até o plano é verde; até 1,5× o plano, âmbar; acima disso, vermelho. */
export const NEAR_RATIO = 1.5;

type Level = 'ok' | 'near' | 'over';
const levelOf = (value: number, plan: number): Level =>
  value <= plan ? 'ok' : value <= plan * NEAR_RATIO ? 'near' : 'over';

/**
 * Mapa do mês: uma barra por dia na cor do quanto passou do plano (verde, âmbar,
 * vermelho), a linha tracejada do plano e, no mês corrente, onde o mês fecha nesse ritmo.
 */
export function MonthMap({ daily, plan, day, projection = null }: MonthMapProps) {
  const D = daily.length;
  const past = daily.slice(0, day);
  const counts = { ok: 0, near: 0, over: 0 };
  past.forEach((value) => {
    counts[levelOf(value, plan)] += 1;
  });
  const top = Math.max(plan, ...past) * 1.08 || 1;
  const lineAt = `${(plan / top) * 100}%`;
  const above = counts.near + counts.over;
  const summary =
    above === 1 ? t('map.overOne') : above > 1 ? t('map.over', { days: above }) : t('map.none');

  return (
    <section className="map" aria-labelledby="map-title">
      <div className="map-head">
        <h3 id="map-title">{t('map.title')}</h3>
        {projection !== null ? (
          <span className={`map-count${projection < 0 ? ' over' : ''}`}>
            {t('map.projection', {
              amount: `${projection < 0 ? '−' : ''}${formatBRL(Math.abs(projection))}`,
            })}
          </span>
        ) : (
          <span className={`map-count${above > 0 ? ' over' : ''}`}>{summary}</span>
        )}
      </div>
      <div
        className="map-bars"
        role="img"
        aria-label={t('map.labelColors', {
          ok: counts.ok,
          near: counts.near,
          over: counts.over,
          plan: formatBRL(plan),
        })}
      >
        <span className="map-line" style={{ bottom: lineAt }} />
        {daily.map((value, index) => {
          const n = index + 1;
          const future = n > day;
          const cls = future ? 'future' : levelOf(value, plan);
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
      </ul>
    </section>
  );
}
