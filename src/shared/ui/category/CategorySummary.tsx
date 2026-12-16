import { useId, useState } from 'react';
import { formatBRL } from '../../lib/format/currency';
import { sentenceCase } from '../../lib/format/labels';
import { CATEGORY_LABELS, VARIABLE_CATEGORIES } from '../constants';
import { CategoryTile, categoryKey } from './CategoryTile';
import { t } from './i18n';
import './categorySummary.css';
import { toCents } from '../../lib/money';

export interface CategoryTotal {
  key: string;
  label: string;
  total: number;
}

const ORDER = Object.keys(CATEGORY_LABELS);

/**
 * Soma do mês por categoria, da maior para a menor (categoria desconhecida vai em "Outro").
 * Serve para gastos, contas fixas e parcelas: só precisa da categoria e do valor.
 */
export function categoryTotals(
  items: ReadonlyArray<{ category?: string | null; amount: number }>
): CategoryTotal[] {
  const cents = new Map<string, number>();
  items.forEach((item) => {
    const key = categoryKey(item.category);
    cents.set(key, (cents.get(key) ?? 0) + toCents(item.amount));
  });
  return [...cents.entries()]
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({
      key,
      label: VARIABLE_CATEGORIES[key] ?? sentenceCase(CATEGORY_LABELS[key] ?? key),
      total: value / 100,
    }))
    .sort((a, b) => b.total - a.total || ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
}

interface CategorySummaryProps {
  totals: CategoryTotal[];
  /** O que entra na soma ("tudo do mês" × "só gastos do dia a dia"), sob o título. */
  subtitle: string;
  /** Quantas categorias aparecem antes do "ver todas" (sem limite: todas). */
  limit?: number;
  /** Com `onSelect`, tocar numa categoria filtra (USO-11); tocar de novo limpa. */
  onSelect?: (key: string | null) => void;
  selected?: string | null;
}

/**
 * "Por categoria" (TELAS-06): o mesmo bloco em Hoje e em Lançamentos. Barra empilhada com a
 * cor de cada categoria e, como legenda, a lista com nome, desenho e valor. Com `limit`,
 * mostra as maiores e "ver todas".
 */
export function CategorySummary({
  totals,
  subtitle,
  limit,
  onSelect,
  selected = null,
}: CategorySummaryProps) {
  const [all, setAll] = useState(false);
  const id = useId();
  const sum = totals.reduce((acc, entry) => acc + entry.total, 0);
  const cut = limit !== undefined && totals.length > limit && !all;
  const shown = cut ? totals.slice(0, limit) : totals;
  const row = (entry: CategoryTotal) => (
    <>
      <CategoryTile category={entry.key} size={32} />
      <span>{entry.label}</span>{' '}
      <span className="cat-share num">
        {t('categories.share', { percent: Math.round((entry.total / sum) * 100) })}
      </span>{' '}
      <b className="num">{formatBRL(entry.total)}</b>
    </>
  );
  const described = totals.map((entry) => `${entry.label} ${formatBRL(entry.total)}`).join(', ');

  return (
    <section className="cat-summary" aria-labelledby={`${id}-title`}>
      <div className="cat-head">
        <h3 id={`${id}-title`}>{t('categories.title')}</h3>
        <p className="cat-sub">{subtitle}</p>
      </div>
      {totals.length === 0 ? (
        <p className="empty">{t('categories.empty')}</p>
      ) : (
        <>
          <span
            className="cat-bar"
            role="img"
            aria-label={t('categories.bar', { subtitle, list: described })}
          >
            {totals.map((entry) => (
              <span
                key={entry.key}
                className={`seg-${entry.key}`}
                style={{ width: `${sum > 0 ? (entry.total / sum) * 100 : 0}%` }}
              />
            ))}
          </span>
          <ul className="cat-rows" id={`${id}-list`}>
            {shown.map((entry) => (
              <li key={entry.key}>
                {onSelect ? (
                  <button
                    type="button"
                    className={`cat-pick${selected === entry.key ? ' on' : ''}`}
                    aria-pressed={selected === entry.key}
                    onClick={() => onSelect(selected === entry.key ? null : entry.key)}
                  >
                    {/* WCAG 2.5.3: o nome é o próprio texto visível, com "Ver só" antes. */}
                    <span className="sr-only">{t('categories.pickPrefix')}</span> {row(entry)}
                  </button>
                ) : (
                  row(entry)
                )}
              </li>
            ))}
          </ul>
          {limit !== undefined && totals.length > limit ? (
            <button
              type="button"
              className="cat-more"
              aria-expanded={all}
              aria-controls={`${id}-list`}
              onClick={() => setAll((value) => !value)}
            >
              {all ? t('categories.less') : t('categories.more', { count: totals.length })}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
