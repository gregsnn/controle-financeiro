import type { MonthView } from '../../../shared/domain/types';
import { formatMoney } from '../../../shared/lib/utils';
import { t } from '../i18n';
import { CHART_FONT, chartAxisColor, chartGridColor, chartPaidColor } from './chartTheme';

export function hasInstallmentBarData(monthView: MonthView): boolean {
  return buildInstallmentBarConfig(monthView) !== null;
}

export function buildInstallmentBarConfig(monthView: MonthView) {
  if (monthView.installments.length === 0) {
    return null;
  }

  const labels = monthView.installments.map((item) => item.name);
  const monthValues = monthView.installments.map((item) => Number(item.installmentValue || 0));

  return {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: t('chart.installmentMonth'),
          data: monthValues,
          backgroundColor: chartPaidColor(),
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: { dataset: { label?: string }; raw: number }) =>
              `${ctx.dataset.label ?? ''}: ${formatMoney(ctx.raw)}`,
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          ticks: {
            callback: (v: number) => `R$${v}`,
            color: chartAxisColor(),
            font: CHART_FONT,
          },
          grid: { color: chartGridColor() },
        },
        y: {
          stacked: true,
          ticks: { color: chartAxisColor(), font: CHART_FONT },
          grid: { color: chartGridColor() },
        },
      },
    },
  };
}
