/**
 * Fonte única de datas do app. Dia e mês são sempre calculados no fuso local
 * (nunca via `toISOString`, que usa UTC e muda o dia depois das 21h no Brasil).
 */

const pad = (value: number): string => String(value).padStart(2, '0');

/** `YYYY-MM-DD` no fuso local. */
export function toLocalDate(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `YYYY-MM` no fuso local. */
export function toMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** Converte `YYYY-MM` no primeiro dia do mês, à meia-noite local. */
export function parseMonthKey(key: string): Date {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, (month || 1) - 1, 1);
}

/** Soma `amount` meses a um `YYYY-MM` (aritmética pura, sem Date). */
export function addMonths(key: string, amount: number): string {
  const [year, month] = key.split('-').map(Number);
  const total = year * 12 + (month - 1) + amount;
  const nextYear = Math.floor(total / 12);
  const nextMonth = total - nextYear * 12 + 1;
  return `${nextYear}-${pad(nextMonth)}`;
}

/** Quantidade de meses de `from` até `to` (ambos `YYYY-MM`). */
export function monthDiff(from: string, to: string): number {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

/** Número de dias do mês `YYYY-MM`. */
export function daysInMonth(key: string): number {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month, 0).getDate();
}

/** Timestamp ISO (UTC). Só para carimbos como `updatedAt`/`exportedAt`, nunca para dia ou mês. */
export function nowISO(): string {
  return new Date().toISOString();
}

/**
 * Dia em que um compromisso do dia `day` cai no mês `key`: o dia 31 em fevereiro vira o
 * último dia do mês (28 ou 29), como a fatura do cartão já fazia. `null` sem dia.
 */
export function effectiveDay(day: number | null | undefined, key: string): number | null {
  const value = Number(day);
  if (!Number.isInteger(value) || value < 1) return null;
  return Math.min(value, daysInMonth(key));
}
