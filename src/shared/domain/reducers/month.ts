import { addMonths } from '../../lib/dates';

/** Aritmética por mês (sem setMonth): dia 31 + 1 mês não pula fevereiro. */
export function changeMonth(viewMonth: string, step: number): string {
  return addMonths(viewMonth, step);
}
