import type { MonthView } from '../domain/types';
import { daysInMonth } from '../lib/dates';
import { toCents } from '../lib/money';

/**
 * Gasto variável de cada dia do mês (índice 0 = dia 1), em reais. Base do "Mapa do mês"
 * e das barras por dia em Lançamentos. Gastos sem data ou de outro mês ficam de fora.
 */
export function selectDailySpend(monthView: MonthView, monthKey: string): number[] {
  const totals = new Array<number>(daysInMonth(monthKey)).fill(0);
  monthView.variableExpenses.forEach((item) => {
    if (!item.date || item.date.slice(0, 7) !== monthKey) return;
    const index = Number(item.date.slice(8, 10)) - 1;
    if (index >= 0 && index < totals.length) {
      totals[index] += toCents(item.amount);
    }
  });
  return totals.map((value) => value / 100);
}
