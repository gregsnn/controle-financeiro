import { formatBRL } from '../../../shared/lib/format/currency';
import { t } from '../i18n';

interface MonthMapProps {
  /** Gasto variável de cada dia (índice 0 = dia 1). */
  daily: readonly number[];
  /** Cota planejada por dia (`L / D`). */
  plan: number;
  /** Dia de hoje; dias depois dele ainda não chegaram. `D` no mês fechado. */
  day: number;
}

/**
 * Mapa do mês: uma barra por dia, com a linha da cota planejada. Os dias acima da cota
 * ficam vermelhos, e o texto ao lado conta quantos foram.
 */
export function MonthMap({ daily, plan, day }: MonthMapProps) {
  const D = daily.length;
  const past = daily.slice(0, day);
  const over = past.filter((value) => value > plan).length;
  const top = Math.max(plan, ...past) * 1.08 || 1;
  const lineAt = `${(plan / top) * 100}%`;
  const summary =
    over === 1 ? t('map.overOne') : over > 1 ? t('map.over', { days: over }) : t('map.none');

  return (
    <section className="map" aria-labelledby="map-title">
      <div className="map-head">
        <h3 id="map-title">{t('map.title')}</h3>
        <span className={`map-count${over > 0 ? ' over' : ''}`}>{summary}</span>
      </div>
      <div
        className="map-bars"
        role="img"
        aria-label={t('map.label', { summary, plan: formatBRL(plan) })}
      >
        <span className="map-line" style={{ bottom: lineAt }} />
        {daily.map((value, index) => {
          const n = index + 1;
          const future = n > day;
          const cls = future ? 'future' : value > plan ? 'over' : '';
          const height = future ? 6 : Math.max(value > 0 ? 4 : 2, (value / top) * 100);
          return (
            <span
              key={n}
              className={`map-bar ${cls}${n === day && day < D ? ' today' : ''}`}
              style={{ height: future ? `${height}px` : `${height}%` }}
            />
          );
        })}
      </div>
      <div className="map-axis" aria-hidden="true">
        <span>1</span>
        {day > 0 && day < D ? <span>{t('map.today', { day })}</span> : null}
        <span>{D}</span>
      </div>
      <ul className="map-legend" aria-hidden="true">
        <li>
          <span className="sw" />
          {t('map.inside')}
        </li>
        <li>
          <span className="sw over" />
          {t('map.above')}
        </li>
        <li>
          <span className="sw line" />
          {t('map.plan', { plan: formatBRL(plan) })}
        </li>
      </ul>
    </section>
  );
}
