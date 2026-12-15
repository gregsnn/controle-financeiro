import { getDateFormat } from '../../shared/lib/format/intl';
import { useFinanceActions, useFinanceSelector } from '../../shared/state/hooks';
import { selectViewDate } from '../../shared/state/selectors';
import { Icon } from '../../shared/ui/icons/Icon';
import { t } from '../i18n';

/** "dezembro de 2026" com setas de 44 px. */
export function MonthStepper({ className = '' }: { className?: string }) {
  const viewDate = useFinanceSelector(selectViewDate);
  const { changeMonth } = useFinanceActions();
  const label = getDateFormat({ month: 'long', year: 'numeric' }).format(viewDate);
  // TELAS-15: no celular estreito o cabeçalho cabe numa linha com o mês abreviado.
  const short = getDateFormat({ month: 'short', year: 'numeric' }).format(viewDate);

  return (
    <div className={`month ${className}`} role="group" aria-label={t('month.nav')}>
      <button
        type="button"
        className="iconbtn"
        onClick={() => changeMonth(-1)}
        aria-label={t('month.prev')}
      >
        <Icon name="left" />
      </button>
      <h1 className="month-label" aria-live="polite">
        <span className="month-long">{label}</span>
        <span className="month-short" aria-hidden="true">
          {short}
        </span>
      </h1>
      <button
        type="button"
        className="iconbtn"
        onClick={() => changeMonth(1)}
        aria-label={t('month.next')}
      >
        <Icon name="right" />
      </button>
    </div>
  );
}
