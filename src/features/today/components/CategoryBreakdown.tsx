import { useState } from 'react';
import { useFinanceSelector } from '../../../shared/state/hooks';
import { selectMonthView } from '../../../shared/state/selectors';
import { buildCategorySeries } from '../charts/chartSeries';
import { useCharts } from '../charts/useCharts';
import { t } from '../i18n';

/** Bloco recolhido no fim de Hoje; o Chart.js só carrega quando ele é aberto. */
export function CategoryBreakdown() {
  const [open, setOpen] = useState(false);
  const monthView = useFinanceSelector(selectMonthView);
  const { pieChartRef } = useCharts(monthView, 'categories', open ? 'resumo' : 'fechado');
  const hasData = buildCategorySeries(monthView).values.length > 0;

  return (
    <details
      className="breakdown"
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <span>{t('chart.title')}</span>
        <span className="breakdown-hint">{t('chart.hint')}</span>
      </summary>
      {open ? (
        hasData ? (
          <div className="breakdown-canvas">
            <canvas ref={pieChartRef} role="img" aria-label={t('chart.label')}></canvas>
          </div>
        ) : (
          <p className="empty">{t('chart.empty')}</p>
        )
      ) : null}
    </details>
  );
}
