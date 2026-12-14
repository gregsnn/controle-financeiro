import { useEffect, useRef } from 'react';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import type { MarginStatus, MonthMargin } from '../../../shared/selectors/monthMargin';
import { Icon } from '../../../shared/ui/icons/Icon';
import { PaceChip, Ruler } from '../../../shared/ui/pace';
import { RichText } from '../../../shared/ui/RichText';
import { t } from '../i18n';

interface CaptureImpactProps {
  before: MonthMargin;
  after: MonthMargin;
  monthKey: string;
  /** "Mercado, R$ 230,00 em 3x no Nubank". */
  saved: string;
  /** Frase extra depois do "Antes" (ex.: "Só a parcela de R$ 76,67 pesa em dezembro."). */
  note?: string;
  canUndo: boolean;
  onUndo: () => void;
  onAnother: () => void;
}

const RANK: Record<MarginStatus, number> = { neutral: -1, ok: 0, warn: 1, over: 2 };

/** O estado do mês piorou com o lançamento (No ritmo → Apertando, etc.). */
export function isWorse(before: MonthMargin, after: MonthMargin): boolean {
  return RANK[before.status] >= 0 && RANK[after.status] > RANK[before.status];
}

function perDay(margin: MonthMargin) {
  return margin.Q !== null && margin.S >= 0 ? formatBRL(margin.Q) : null;
}

/** Texto lido pela região de status do diálogo: salvo, quanto sobra e, se piorou, o aviso. */
export function impactAnnouncement(
  before: MonthMargin,
  after: MonthMargin,
  saved: string,
  monthKey: string
): string {
  const parts = [t('impact.saved', { what: saved })];
  // Mês futuro também é "neutral" (previsão): só falta receita quando o motivo diz.
  if (after.reason === 'noRevenue') {
    parts.push(t('impact.noRevenue', { month: formatMonthName(monthKey) }));
  } else {
    parts.push(
      after.S >= 0
        ? t('impact.left', { amount: formatBRL(after.S) })
        : t('impact.passed', { amount: formatBRL(after.S) })
    );
    if (isWorse(before, after)) {
      parts.push(
        t('impact.worse', {
          from: t(`state.${before.status}`),
          to: t(`state.${after.status}`),
        })
      );
    }
  }
  return parts.join('. ').replace(/<[^>]+>/g, '');
}

/**
 * Depois de salvar: quanto sobra no mês e por dia, como era antes, aviso se o estado
 * piorou e a régua já com o gasto novo.
 */
export function CaptureImpact({
  before,
  after,
  monthKey,
  saved,
  note,
  canUndo,
  onUndo,
  onAnother,
}: CaptureImpactProps) {
  const anotherRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    anotherRef.current?.focus();
  }, []);

  const neutral = after.reason === 'noRevenue';
  const worse = isWorse(before, after);
  const afterPerDay = perDay(after);
  const beforePerDay = perDay(before);
  const above = after.Vtoday - after.E;
  const beforeText = beforePerDay
    ? t('impact.beforePerDay', { amount: formatBRL(before.S), perDay: beforePerDay })
    : t('impact.before', { amount: formatBRL(before.S) });

  return (
    <div className="impact">
      <p className="impact-saved">
        <Icon name="ok" />
        <span>{t('impact.saved', { what: saved })}</span>
      </p>

      {neutral ? (
        <p className="impact-delta">
          {t('impact.noRevenue', { month: formatMonthName(monthKey) })}
          {note ? ` ${note}` : ''}
        </p>
      ) : (
        <>
          <p className={`impact-big${after.S < 0 ? ' over' : ''}`}>
            {after.S >= 0
              ? t('impact.left', { amount: formatBRL(after.S) })
              : t('impact.passed', { amount: formatBRL(after.S) })}
          </p>
          <p className="impact-per">
            {afterPerDay ? t('impact.perDay', { amount: afterPerDay }) : t('impact.perMonth')}
          </p>
          <p className="impact-delta">
            {beforeText}
            {note ? ` ${note}` : ''}
          </p>
          {worse ? (
            <div className={`notice ${after.status}`}>
              <Icon name={after.status} />
              <span>
                <RichText
                  text={
                    t('impact.worse', {
                      from: t(`state.${before.status}`),
                      to: t(`state.${after.status}`),
                    }) +
                    (after.tense === 'current' && above > 0
                      ? t('impact.worseAbove', { amount: formatBRL(above) })
                      : '')
                  }
                />
              </span>
            </div>
          ) : (
            <p className="impact-chip">
              <PaceChip
                status={after.status}
                label={after.tense === 'future' ? t('impact.forecast') : undefined}
                soft
              />
            </p>
          )}
          <Ruler
            V={after.tense === 'current' ? after.Vtoday : after.V}
            L={after.L}
            E={after.E}
            day={after.tense === 'current' ? after.d : null}
            D={after.D}
            status={after.status}
            withReading={false}
          />
        </>
      )}

      <div className="capture-acts">
        {canUndo ? (
          <button type="button" className="btn btn-ghost impact-undo" onClick={onUndo}>
            <Icon name="undo" />
            {t('impact.undo')}
          </button>
        ) : null}
        <button
          ref={anotherRef}
          type="button"
          className="btn btn-primary impact-another"
          onClick={onAnother}
        >
          {t('impact.another')}
        </button>
      </div>
    </div>
  );
}
