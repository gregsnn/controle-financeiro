export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

import type { FixedExpense } from '../domain/types';

import { addMonths, toMonthKey } from './dates';
import { currencyFormatter, formatCurrency } from './format/currency';
import { formatMonthYear } from './format/intl';

export const currency = currencyFormatter;

export function formatMoney(value: unknown): string {
  return formatCurrency(value);
}

export function resolvePaymentMethod(item: Pick<FixedExpense, 'paymentMethod' | 'card'>) {
  if (item.paymentMethod === 'cartao' && item.card) return item.card;
  return item.paymentMethod || 'boleto';
}

export function monthKey(date?: Date | null): string {
  return toMonthKey(date || new Date());
}

export function monthLabel(date: Date): string {
  return formatMonthYear(date);
}

export function previousMonthKey(key: string): string {
  return addMonths(key, -1);
}

/**
 * Encerra uma fixa/receita/parcela no mês anterior ao atual (semântica de domínio,
 * não exclusão): grava `field` com o mês de encerramento, sem adiantar um encerramento já menor.
 */
export function softDeleteItem<T extends object>(item: T, currentDate: Date, field: keyof T): T {
  const closingMonth = previousMonthKey(toMonthKey(new Date(currentDate)));
  const currentValue = item[field];
  return {
    ...item,
    [field]:
      typeof currentValue === 'string' && currentValue < closingMonth ? currentValue : closingMonth,
  };
}

export function isMonthInRange(
  monthKeyValue: string,
  startMonth: string | null,
  endMonth: string | null
): boolean {
  if (startMonth && monthKeyValue < startMonth) return false;
  if (endMonth && monthKeyValue > endMonth) return false;
  return true;
}

export function formatStartMonth(monthKeyValue: string | null): string {
  if (!monthKeyValue) return '-';
  const [year, month] = monthKeyValue.split('-');
  const monthNames = [
    'Jan',
    'Fev',
    'Mar',
    'Abr',
    'Mai',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Out',
    'Nov',
    'Dez',
  ];
  const monthName = monthNames[parseInt(month, 10) - 1] || month;
  return `${monthName}/${year}`;
}
