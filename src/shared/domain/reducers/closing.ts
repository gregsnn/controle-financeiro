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

export function closeInstallment(item: Installment, viewMonth: string): Installment {
  return softDeleteItem(item, parseMonthKey(viewMonth), 'closedAt');
}
