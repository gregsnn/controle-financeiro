import { parseMonthKey } from '../../lib/dates';
import { softDeleteItem } from '../../lib/utils';
import type { FixedExpense, Installment, Revenue } from '../types';

/**
 * "Remover" fixa ou receita é encerrar no mês anterior ao visualizado
 * (semântica de domínio, não exclusão): o histórico continua visível.
 */
export function closeFixedExpense(item: FixedExpense, viewMonth: string): FixedExpense {
  return softDeleteItem(item, parseMonthKey(viewMonth), 'endMonth');
}

export function closeRevenue(item: Revenue, viewMonth: string): Revenue {
  return softDeleteItem(item, parseMonthKey(viewMonth), 'endMonth');
}

/**
 * Encerra a parcela no mês anterior ao visto, mas nunca antes de `keepThrough`: a parcela
 * que já está numa fatura fechada continua nela (DADOS-16). Um fim já menor fica.
 */
export function closeInstallment(
  item: Installment,
  viewMonth: string,
  keepThrough?: string | null
): Installment {
  const closed = softDeleteItem(item, parseMonthKey(viewMonth), 'closedAt');
  if (!keepThrough || !closed.closedAt || keepThrough <= closed.closedAt) return closed;
  const current = item.closedAt;
  return {
    ...closed,
    closedAt: typeof current === 'string' && current < keepThrough ? current : keepThrough,
  };
}
