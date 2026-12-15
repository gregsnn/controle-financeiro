import { useState, type ReactNode } from 'react';
import { formatBRL } from '../../../shared/lib/format/currency';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectMonthFixedExpenses,
  selectMonthInstallments,
  selectMonthRevenues,
  selectViewMonthMargin,
} from '../../../shared/state/selectors';
import { t } from '../i18n';

export type CommitmentSegment = 'fixas' | 'parcelas' | 'receitas';

const SEGMENTS: Array<{ id: CommitmentSegment; label: string }> = [
  { id: 'fixas', label: t('filter.fixed') },
  { id: 'parcelas', label: t('filter.installments') },
  { id: 'receitas', label: t('filter.revenues') },
];

interface CommitmentsScreenProps {
  /** As listas vêm de cada feature (fixas, parcelas, receitas), montadas pelo shell. */
  fixed: ReactNode;
  installments: ReactNode;
  revenues: ReactNode;
  initialSegment?: CommitmentSegment;
}

/**
 * Compromissos: abas Fixas, Parcelas e Receitas (a ativa preenchida, com a contagem do
 * mês), e a lista de cada uma agrupada por urgência.
 */
export function CommitmentsScreen({
  fixed,
  installments,
  revenues,
  initialSegment = 'fixas',
}: CommitmentsScreenProps) {
  const [segment, setSegment] = useState<CommitmentSegment>(initialSegment);
  const margin = useFinanceSelector(selectViewMonthMargin);
  const counts: Record<CommitmentSegment, number> = {
    fixas: useFinanceSelector(selectMonthFixedExpenses).length,
    parcelas: useFinanceSelector(selectMonthInstallments).length,
    receitas: useFinanceSelector(selectMonthRevenues).length,
  };
  const committed = formatBRL(margin.F + margin.P);
  const tabId = (id: CommitmentSegment) => `commit-tab-${id}`;

  return (
    <div className="commitments">
      <div className="pagehead commit-head">
        <div>
          <h2>{t('screen.title')}</h2>
          <p className="num">
            {margin.R > 0
              ? t('screen.summary', { committed, revenue: formatBRL(margin.R) })
              : t('screen.summaryNoRevenue', { committed })}
          </p>
        </div>
        <div className="pills commit-tabs" role="tablist" aria-label={t('filter.label')}>
          {SEGMENTS.map((item) => (
            <button
              key={item.id}
              id={tabId(item.id)}
              type="button"
              role="tab"
              aria-selected={segment === item.id}
              aria-controls="commit-panel"
              className={`tab-${item.id}`}
              onClick={() => setSegment(item.id)}
            >
              <span className="pill-dot" aria-hidden="true" />
              {item.label}
              <span className="pill-count">{counts[item.id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div id="commit-panel" role="tabpanel" aria-labelledby={tabId(segment)}>
        {segment === 'fixas' ? fixed : null}
        {segment === 'parcelas' ? installments : null}
        {segment === 'receitas' ? revenues : null}
      </div>
    </div>
  );
}
