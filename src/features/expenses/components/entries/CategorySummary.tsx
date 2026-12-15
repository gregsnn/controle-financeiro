import { useId, useState } from 'react';
import type { VariableExpense } from '../../../../shared/domain/types';
import { formatBRL } from '../../../../shared/lib/format/currency';
import { sentenceCase } from '../../../../shared/lib/format/labels';
import { CategoryTile, categoryKey } from '../../../../shared/ui/category/CategoryTile';
import { CATEGORY_LABELS, VARIABLE_CATEGORIES } from '../../../../shared/ui/constants';
import { t } from '../../i18n';

export interface CategoryTotal {
  key: string;
  label: string;
  total: number;
}

const ORDER = Object.keys(VARIABLE_CATEGORIES);

/** Soma do mês por categoria, da maior para a menor (categoria desconhecida vai em "Outro"). */
export function categoryTotals(items: readonly VariableExpense[]): CategoryTotal[] {
  const cents = new Map<string, number>();
  items.forEach((item) => {
    const key = categoryKey(item.category);
    cents.set(key, (cents.get(key) ?? 0) + Math.round(Number(item.amount || 0) * 100));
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

/**
 * "Por categoria": barra empilhada com a cor de cada categoria e a legenda. No celular abre
 * a lista com os valores; no computador (`panel`) a lista fica sempre aberta, ao lado.
 */
export function CategorySummary({
  totals,
  panel = false,
}: {
  totals: CategoryTotal[];
  panel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const sum = totals.reduce((acc, entry) => acc + entry.total, 0);
  const showList = panel || open;
  const described = totals.map((entry) => `${entry.label} ${formatBRL(entry.total)}`).join(', ');

  const bar = (
    <span className="cat-bar" role="img" aria-label={t('categories.bar', { list: described })}>
      {totals.map((entry) => (
        <span
          key={entry.key}
          className={`seg-${entry.key}`}
          style={{ width: `${sum > 0 ? (entry.total / sum) * 100 : 0}%` }}
        />
      ))}
    </span>
  );
  const legend = (
    <span className="cat-legend" aria-hidden="true">
      {totals.map((entry) => (
        <span key={entry.key}>
          <i className={`seg-${entry.key}`} />
          {entry.label}
        </span>
      ))}
    </span>
  );
  const rows = (
    <ul className="cat-rows" id={listId} hidden={!showList}>
      {totals.map((entry) => (
        <li key={entry.key}>
          <CategoryTile category={entry.key} size={32} />
          <span>{entry.label}</span>
          <b className="num">{formatBRL(entry.total)}</b>
        </li>
      ))}
    </ul>
  );

  if (panel) {
    return (
      <section className="cat-summary panel" aria-labelledby={`${listId}-title`}>
        <h3 id={`${listId}-title`}>{t('categories.title')}</h3>
        {bar}
        {rows}
      </section>
    );
  }
  return (
    <section className="cat-summary" aria-labelledby={`${listId}-title`}>
      <button
        type="button"
        className="cat-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <span id={`${listId}-title`}>{t('categories.title')}</span>
        <span className="cat-more">
          {open ? t('categories.less') : t('categories.more')} <span aria-hidden="true">›</span>
        </span>
      </button>
      {bar}
      {showList ? null : legend}
      {rows}
    </section>
  );
}
