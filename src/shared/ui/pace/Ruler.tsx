import { formatBRL } from '../../lib/format/currency';
import type { MarginStatus } from '../../selectors/monthMargin';
import { Icon } from '../icons/Icon';
import { RichText } from '../RichText';
import { t } from './i18n';
import './Ruler.css';

export interface RulerProps {
  /** Variáveis gastas. */
  V: number;
  /** Livre do mês. */
  L: number;
  /** Gasto esperado até hoje. */
  E: number;
  /** Dia marcado pela agulha; `null` esconde a agulha (mês fechado). */
  day: number | null;
  /** Dias do mês. */
  D: number;
  status: MarginStatus;
  /** Mostra a leitura em texto abaixo da régua. */
  withReading?: boolean;
}

/**
 * Régua do mês: a barra é o gasto sobre o Livre, as marcas são os dias e a agulha é
 * hoje (onde o gasto deveria estar). A leitura em texto repete a informação.
 */
export function Ruler({ V, L, E, day, D, status, withReading = true }: RulerProps) {
  const pct = L > 0 ? Math.min(100, Math.max(0, (V / L) * 100)) : 100;
  const at = day === null ? null : (day / D) * 100;
  const todayAt = at === null ? null : Math.max(12, Math.min(88, at));
  const money = { spent: formatBRL(V), free: formatBRL(L), expected: formatBRL(E) };
  const diff = V - E;
  const reading =
    day === null
      ? t('ruler.readClosed', money)
      : status === 'over' && V > L
        ? t('ruler.readOver', money)
        : diff <= 0
          ? t('ruler.readBelow', { ...money, diff: formatBRL(Math.abs(diff)) })
          : t('ruler.readAbove', { ...money, diff: formatBRL(diff) });

  return (
    <div className={`regua ${status}`}>
      <div
        className="regua-scale"
        role="img"
        aria-label={day === null ? t('ruler.labelNoNeedle', money) : t('ruler.label', money)}
      >
        <div className="regua-bar">
          <span className="regua-fill" style={{ width: `${pct}%` }}></span>
        </div>
        <div className="regua-ticks" aria-hidden="true">
          {Array.from({ length: D }, (_, index) => {
            const dayNumber = index + 1;
            const classes = [
              dayNumber % 5 === 0 ? 'five' : '',
              day !== null && dayNumber <= day ? 'past' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return <i key={dayNumber} className={classes || undefined}></i>;
          })}
        </div>
        {at !== null ? <span className="regua-needle" style={{ left: `${at}%` }}></span> : null}
      </div>
      <div className="regua-ends" aria-hidden="true">
        <span>{t('ruler.dayOne')}</span>
        {todayAt !== null && day !== null ? (
          <span className="regua-today" style={{ left: `${todayAt}%` }}>
            {t('ruler.today', { day })}
          </span>
        ) : null}
        <span>{day !== null && day > 24 ? '' : D}</span>
      </div>
      {withReading ? (
        <p className="regua-read">
          <Icon name={status} />
          <span>
            <RichText text={reading} />
          </span>
        </p>
      ) : null}
    </div>
  );
}
