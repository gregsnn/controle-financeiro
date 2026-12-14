import { formatBRL } from '../../../shared/lib/format/currency';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import { t } from '../i18n';

/** Conta aberta: Receitas − Fixas − Parcelas − Variáveis = Sobra. */
export function OpenAccount({ margin }: { margin: MonthMargin }) {
  const noRevenue = margin.reason === 'noRevenue';
  const variablesLabel =
    // "até hoje" só quando não há gasto com data adiante somado na linha.
    margin.tense === 'current' && margin.V === margin.Vtoday
      ? t('calc.variables')
      : t('calc.variablesMonth');
  const over = margin.S < 0;

  return (
    <section aria-labelledby="calc-title">
      <div className="sec">
        <h3 id="calc-title">{noRevenue ? t('calc.titleKnown') : t('calc.title')}</h3>
      </div>
      <div className="list calc">
        <div>
          <span>
            <span className="op"></span>
            {t('calc.revenues')}
          </span>
          {noRevenue ? (
            <span className="muted">{t('calc.revenuesMissing')}</span>
          ) : (
            <span>{formatBRL(margin.R)}</span>
          )}
        </div>
        <div>
          <span>
            <span className="op">−</span>
            {t('calc.fixed')}
          </span>
          <span>{formatBRL(margin.F)}</span>
        </div>
        <div>
          <span>
            <span className="op">−</span>
            {t('calc.installments')}
          </span>
          <span>{formatBRL(margin.P)}</span>
        </div>
        <div>
          <span>
            <span className="op">−</span>
            {variablesLabel}
          </span>
          <span>{formatBRL(margin.V)}</span>
        </div>
        {noRevenue ? null : (
          <div className="sum">
            <span>
              <span className="op">=</span>
              {over ? t('calc.over') : t('calc.leftover')}
            </span>
            <span>
              {over ? '− ' : ''}
              {formatBRL(margin.S)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
