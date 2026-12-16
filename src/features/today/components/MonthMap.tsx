import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatBRL } from '../../../shared/lib/format/currency';
import { getDateFormat } from '../../../shared/lib/format/intl';
import { nextRovingIndex } from '../../../shared/ui/roving';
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
  /** Mês do mapa (`AAAA-MM`), para dizer o dia da semana de cada barra. */
  monthKey?: string;
  /** Abre o dia em Lançamentos (`AAAA-MM-DD`). */
  onOpenDay?: (date: string) => void;
}

const LEVEL_TEXT: Record<DayLevel, 'map.dayOk' | 'map.dayNear' | 'map.dayOver'> = {
  ok: 'map.dayOk',
  near: 'map.dayNear',
  over: 'map.dayOver',
};

const signedBRL = (value: number) => `${value < 0 ? '−' : ''}${formatBRL(Math.abs(value))}`;

/**
 * Mapa do mês: uma barra por dia na cor da régua do dia (dentro, quase no limite, acima),
 * a linha tracejada do plano e, no mês corrente, quanto sobra no fim do mês se continuar
 * assim.
 */
export function MonthMap({
  daily,
  plan,
  day,
  todayRef = null,
  projection = null,
  monthKey,
  onOpenDay,
}: MonthMapProps) {
  const D = daily.length;
  // TELAS-30: um dia escolhido (hoje, de início) mostra dia e valor; setas, toque e o
  // ponteiro escolhem outro dia que já passou.
  const [picked, setPicked] = useState<number | null>(null);
  const lastDay = Math.max(1, Math.min(day, D));
  const selected = Math.min(picked ?? lastDay, lastDay);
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

  const label =
    t('map.labelColors', {
      ok: counts.ok,
      near: counts.near,
      over: counts.over,
      plan: formatBRL(plan),
    }) +
    (todayRef !== null ? t('map.labelToday', { amount: formatBRL(todayRef) }) : '') +
    (projection?.oneOff ? ` ${t('map.projectionOneOff')}` : '');
  const dateOf = (n: number) => (monthKey ? `${monthKey}-${String(n).padStart(2, '0')}` : null);
  const dayName = (n: number) => {
    const date = dateOf(n);
    if (!date) return t('map.dayN', { day: n });
    const [year, month] = date.split('-').map(Number);
    const text = getDateFormat({ weekday: 'long', day: 'numeric' }).format(
      new Date(year, month - 1, n)
    );
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const selectedValue = daily[selected - 1] ?? 0;
  const selectedText = t('map.dayValue', {
    day: dayName(selected),
    amount: formatBRL(selectedValue),
    level: t(LEVEL_TEXT[levelFor(selectedValue, selected)]),
  });
  const pickAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0) return;
    const n = Math.floor(((event.clientX - box.left) / box.width) * D) + 1;
    if (n >= 1 && n <= lastDay) setPicked(n);
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = nextRovingIndex(event.key, selected - 1, lastDay);
    if (next === null) return;
    event.preventDefault();
    setPicked(next + 1);
  };
  const selectedDate = dateOf(selected);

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
      {/* TELAS-30: as barras formam um controle deslizante: o leitor de tela ouve o resumo
          (descrição) e, a cada seta, o dia e o valor; o toque e o ponteiro escolhem o dia. */}
      <div
        className="map-bars"
        role="slider"
        tabIndex={0}
        aria-labelledby="map-title"
        aria-describedby="map-summary"
        aria-valuemin={1}
        aria-valuemax={lastDay}
        aria-valuenow={selected}
        aria-valuetext={selectedText}
        onKeyDown={onKey}
        onPointerDown={pickAt}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse') pickAt(event);
        }}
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
              className={`map-bar ${cls}${n === day && day < D ? ' today' : ''}${
                n === selected ? ' picked' : ''
              }`}
              style={{ height: future ? `${height}px` : `${height}%` }}
              title={future ? undefined : `${dayName(n)} · ${formatBRL(value)}`}
            />
          );
        })}
      </div>
      <p id="map-summary" className="sr-only">
        {label}
      </p>
      <div className="map-axis" aria-hidden="true">
        <span>1</span>
        <span>{Math.ceil(D / 2)}</span>
        <span>{D}</span>
      </div>
      <div className="map-pick">
        <span className="map-pick-text" aria-hidden="true">
          {selectedText}
        </span>
        {onOpenDay && selectedDate && selectedValue > 0 ? (
          <button
            type="button"
            className="btn btn-text map-pick-go"
            onClick={() => onOpenDay(selectedDate)}
          >
            {t('map.openDay')}
          </button>
        ) : null}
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
