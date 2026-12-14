import { useState, type ReactNode } from 'react';
import { formatBRL } from '../../../shared/lib/format/currency';
import { useFinanceSelector } from '../../../shared/state/hooks';
import { selectViewMonthMargin } from '../../../shared/state/selectors';
import { t } from '../i18n';

export type CommitmentSegment = 'tudo' | 'fixas' | 'parcelas' | 'receitas';

const SEGMENTS: Array<{ id: CommitmentSegment; label: string }> = [
  { id: 'tudo', label: t('filter.all') },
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

/** Compromissos: fixas, parcelas e receitas num só lugar, com filtro por segmento. */
export function CommitmentsScreen({
  fixed,
  installments,
  revenues,
  initialSegment = 'tudo',
}: CommitmentsScreenProps) {
  const [segment, setSegment] = useState<CommitmentSegment>(initialSegment);
  const margin = useFinanceSelector(selectViewMonthMargin);
  const committed = formatBRL(margin.F + margin.P);
  const show = (id: CommitmentSegment) => segment === 'tudo' || segment === id;

  return (
    <div className="commitments">
      <div className="pagehead">
        <div>
          <h2>{t('screen.title')}</h2>
          <p className="num">
            {margin.R > 0
              ? t('screen.summary', { committed, revenue: formatBRL(margin.R) })
              : t('screen.summaryNoRevenue', { committed })}
          </p>
        </div>
      </div>
      <div className="seg" role="group" aria-label={t('filter.label')}>
        {SEGMENTS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={segment === item.id}
            onClick={() => setSegment(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {show('fixas') ? fixed : null}
      {show('parcelas') ? installments : null}
      {show('receitas') ? revenues : null}
    </div>
  );
}
