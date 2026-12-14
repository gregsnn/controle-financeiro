import type { PieMode } from '../../../shared/domain/constants';
import type { MonthView } from '../../../shared/domain/types';
import {
  buildCardSeries,
  buildCardStatusSeries,
  buildCategorySeries,
  buildDonutTooltipLabel,
} from './chartSeries';
import { formatMoney } from '../../../shared/lib/utils';
import {
  CHART_FONT,
  chartAxisColor,
  chartColors,
  chartGridColor,
  chartPaidColor,
  chartToken,
  chartUnpaidColor,
} from './chartTheme';

export function hasPieChartData(monthView: MonthView, pieMode: PieMode): boolean {
  return buildPieChartConfig(monthView, pieMode) !== null;
}

export function buildPieChartConfig(monthView: MonthView, pieMode: PieMode) {
  if (pieMode === 'cardsStatus') {
    const statusSeries = buildCardStatusSeries(monthView);
    const { labels, paidValues, toPayValues } = statusSeries;

    if (labels.length === 0) {
      return null;
    }

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Pago (rastreado)',
            data: paidValues,
            backgroundColor: chartPaidColor(),
            borderRadius: 5,
          },
          {
            label: 'Pendente (rastreado)',
            data: toPayValues,
            backgroundColor: chartUnpaidColor(),
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { color: chartAxisColor(), font: CHART_FONT, boxWidth: 10, boxHeight: 10 },
          },
          tooltip: {
            callbacks: {
              label: (ctx: { raw: number; dataset: { label: string } }) =>
                `${ctx.dataset.label}: ${formatMoney(ctx.raw)}`,
              footer: () => 'Baseado em despesas fixas e parcelas.',
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { color: chartGridColor() },
            ticks: {
              callback: (v: number) => formatMoney(v),
              color: chartAxisColor(),
              font: CHART_FONT,
            },
          },
          y: {
            stacked: true,
            ticks: { color: chartAxisColor(), font: CHART_FONT },
            grid: { display: false },
          },
        },
      },
    };
  }

  const series = pieMode === 'cards' ? buildCardSeries(monthView) : buildCategorySeries(monthView);
  const { labels, values } = series;
  if (values.length === 0) {
    return null;
  }

  return {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: chartColors().slice(0, values.length),
          borderWidth: 2,
          borderColor: chartToken('--chart-border'),
          hoverBorderColor: 'transparent',
          hoverOffset: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: buildDonutTooltipLabel } },
      },
    },
  };
}
