import { formatBRL } from '../../../shared/lib/format/currency';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardBillGap } from '../../../shared/selectors/cardCycle';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { Icon } from '../../../shared/ui/icons/Icon';
import { t } from '../i18n';

interface Row {
  key: string;
  label: string;
  value: number;
  sign: '' | '−';
  tone?: 'in' | 'over';
  swatch?: string;
  note?: string;
}

/**
 * Conta do mês: receitas menos fixas, parcelas, gastos e a fatura além do lançado, com
 * uma barra empilhada colorida (cada parte com a cor da sua linha) e a sobra.
 */
export function OpenAccount({
  margin,
  gaps = [],
  cardCount = 0,
  onOpenCards,
}: {
  margin: MonthMargin;
  gaps?: readonly CardBillGap[];
  /** Quantos cartões existem: o rodapé leva às faturas de todos (TELAS-04). */
  cardCount?: number;
  onOpenCards?: () => void;
}) {
  const noRevenue = margin.reason === 'noRevenue';
  const over = margin.S < 0;
  const rows: Row[] = [
    { key: 'r', label: t('calc.revenues'), value: margin.R, sign: '', tone: 'in', swatch: 'in' },
    { key: 'f', label: t('calc.fixedLong'), value: margin.F, sign: '−', swatch: 'fixed' },
    { key: 'p', label: t('calc.installments'), value: margin.P, sign: '−', swatch: 'inst' },
    { key: 'v', label: t('calc.variablesSpent'), value: margin.V, sign: '−', swatch: 'var' },
  ];
  if (margin.G > 0) {
    rows.push({
      key: 'g',
      label: t('calc.gap'),
      value: margin.G,
      sign: '−',
      tone: 'over',
      swatch: 'gap',
      note: gaps
        .map((gap) =>
          t('calc.gapNote', {
            name: normalizeCardName(gap.name),
            informed: formatBRL(gap.informed),
            launched: formatBRL(gap.launched),
          })
        )
        .join('; '),
    });
  }
  const spent = margin.F + margin.P + margin.V + margin.G;
  const whole = Math.max(margin.R, spent) || 1;
  const pct = (value: number) => `${(Math.max(0, value) / whole) * 100}%`;

  return (
    <section className="account" aria-labelledby="calc-title">
      <h3 id="calc-title">{noRevenue ? t('calc.titleKnown') : t('calc.account')}</h3>
      {noRevenue ? null : (
        <div
          className="account-stack"
          role="img"
          aria-label={t('calc.stackLabel', {
            revenues: formatBRL(margin.R),
            fixed: formatBRL(margin.F),
            installments: formatBRL(margin.P),
            variables: formatBRL(margin.V),
            gap: margin.G > 0 ? t('calc.stackGap', { gap: formatBRL(margin.G) }) : '',
            leftover: formatBRL(Math.abs(margin.S)),
            leftoverLabel: over ? t('calc.shortLower') : t('calc.leftoverLower'),
          })}
        >
          <span className="fixed" style={{ width: pct(margin.F) }} />
          <span className="inst" style={{ width: pct(margin.P) }} />
          <span className="var" style={{ width: pct(margin.V) }} />
          {margin.G > 0 ? <span className="gap" style={{ width: pct(margin.G) }} /> : null}
          {over ? (
            <span className="short" style={{ width: pct(spent - margin.R) }} />
          ) : (
            <span className="left" style={{ width: pct(margin.S) }} />
          )}
        </div>
      )}
      <ul className="account-rows">
        {rows.map((row) => (
          <li key={row.key} className={row.tone ?? ''}>
            <span className={`sw ${row.swatch}`} aria-hidden="true" />
            <span className="account-label">
              {row.label}
              {row.note ? <span className="account-note">{row.note}</span> : null}
            </span>
            {row.key === 'r' && noRevenue ? (
              <span className="muted">{t('calc.revenuesMissing')}</span>
            ) : (
              <span className="num">
                {row.sign ? `${row.sign} ` : ''}
                {formatBRL(row.value)}
              </span>
            )}
          </li>
        ))}
        {noRevenue ? null : (
          <li className={`sum${over ? ' over' : ''}`}>
            {/* DADOS-34 / USO-02: sobra negativa vira "Falta no mês", sem sinal. */}
            <span className="account-label">{over ? t('calc.short') : t('calc.leftover')}</span>
            <span className="num">{formatBRL(Math.abs(margin.S))}</span>
          </li>
        )}
      </ul>
      {cardCount > 0 && onOpenCards ? (
        <button type="button" className="account-bills" onClick={onOpenCards}>
          <span>{t('calc.bills')}</span>
          <span className="account-bills-go">
            {cardCount === 1 ? t('calc.billsOne') : t('calc.billsCount', { count: cardCount })}
            <Icon name="chev" />
          </span>
        </button>
      ) : null}
    </section>
  );
}
