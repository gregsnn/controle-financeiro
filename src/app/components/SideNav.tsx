import type { ReactNode } from 'react';
import { formatBRL } from '../../shared/lib/format/currency';
import { normalizeCardName } from '../../shared/lib/i18n';
import { shownStatus, todayOver } from '../../shared/selectors/monthMargin';
import { useFinanceSelector } from '../../shared/state/hooks';
import { selectViewMonthBillGaps, selectViewMonthMargin } from '../../shared/state/selectors';
import { PaceChip } from '../../shared/ui/pace';
import { t } from '../i18n';
import type { RouteId } from '../navigation';
import { SideLinks } from './BottomNav';
import { MonthStepper } from './MonthStepper';
import { Wordmark } from './Wordmark';

interface SideNavProps {
  current: RouteId;
  onNavigate: (id: RouteId) => void;
  /** Botão "Anotar gasto" (Ctrl K). */
  capture?: ReactNode;
  /** Menu de mais opções e tema, ao lado da marca. */
  actions?: ReactNode;
}

/** Menu lateral do desktop: marca, mês, destinos e o resumo do ritmo (fora de Hoje). */
export function SideNav({ current, onNavigate, capture, actions }: SideNavProps) {
  const margin = useFinanceSelector(selectViewMonthMargin);
  const gaps = useFinanceSelector(selectViewMonthBillGaps);
  // No último dia o "pode gastar hoje" seria a sobra inteira (DADOS-29): fica só a sobra.
  const showToday = margin.leftToday !== null && margin.S >= 0 && margin.dr > 1;
  // Mesmos rótulos do herói de Hoje para mês futuro (previsão) e passado (sobrou/faltou).
  const chipLabel =
    margin.reason === 'noRevenue'
      ? undefined
      : margin.tense === 'future'
        ? t('side.forecast')
        : margin.tense === 'past'
          ? margin.S >= 0
            ? t('side.pastOk')
            : t('side.pastOver')
          : todayOver(margin)
            ? t('side.todayOverChip')
            : undefined;
  // DADOS-28: o mesmo selo e a mesma cor do herói quando hoje passou do que podia.
  const status = shownStatus(margin);

  return (
    <aside className="side">
      <div className="side-top">
        <Wordmark />
        {actions ? <div className="side-actions">{actions}</div> : null}
      </div>
      {capture}
      <MonthStepper className="month-boxed" />
      <SideLinks current={current} onNavigate={onNavigate} />
      {/* TELAS-25: em Hoje o herói e a conta do mês já mostram estes números. */}
      {current === 'hoje' ? null : (
        <div className={`pace ${status}`}>
          <PaceChip status={status} label={chipLabel} />
          {margin.reason === 'noRevenue' ? (
            <p className="pace-note">{t('side.noRevenue')}</p>
          ) : (
            <>
              <p className="pace-label">{margin.S < 0 ? t('side.overBy') : t('side.leftover')}</p>
              <p className="pace-value">{formatBRL(Math.abs(margin.S))}</p>
              {margin.S < 0 && gaps.length > 0 ? (
                <p className="pace-note">
                  {t('side.gap', {
                    names: gaps.map((gap) => normalizeCardName(gap.name)).join(', '),
                  })}
                </p>
              ) : null}
              {showToday && margin.leftToday !== null ? (
                <p className="pace-note num">
                  {margin.leftToday >= 0
                    ? t('side.today', { amount: formatBRL(margin.leftToday) })
                    : t('side.todayOver', { amount: formatBRL(-margin.leftToday) })}
                </p>
              ) : null}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
