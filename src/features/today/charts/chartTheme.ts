/**
 * Cores do Chart.js vindas dos tokens (`--chart-*`, `--ok-fill`...). O canvas não lê
 * variáveis CSS, então elas são resolvidas na hora de montar o gráfico, no tema atual.
 * Sem DOM (testes), cai num nome de cor neutro.
 */
const FALLBACK = 'gray';

export function chartToken(name: string): string {
  if (typeof document === 'undefined') return FALLBACK;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || FALLBACK;
}

export const CHART_COLOR_TOKENS = Array.from({ length: 10 }, (_, index) => `--chart-${index + 1}`);

export const chartColors = () => CHART_COLOR_TOKENS.map(chartToken);
export const chartAxisColor = () => chartToken('--chart-axis');
export const chartGridColor = () => chartToken('--chart-grid');
export const chartPaidColor = () => chartToken('--ok-fill');
export const chartUnpaidColor = () => chartToken('--warn-fill');
export const CHART_FONT = { family: 'Geist', size: 12, weight: '500' };
