import { parseMoneyInput } from '../../lib/format/moneyInput';

/** Mensagens das pendências mais comuns dos formulários de CRUD. */
export const FORM_MESSAGES = {
  name: 'Escreva um nome.',
  description: 'Escreva o que foi o gasto.',
  amount: 'Informe um valor maior que zero.',
  day: 'O dia precisa ser um número inteiro de 1 a 31.',
  startMonth: 'Escolha o mês de início.',
  totalInstallments: 'O total de parcelas precisa ser um número inteiro maior que zero.',
  date: 'Escolha uma data válida.',
} as const;

/** Primeira pendência da lista (`[ok, mensagem]`) ou `null` se todas estão ok. */
export function firstPending(checks: ReadonlyArray<readonly [boolean, string]>): string | null {
  return checks.find(([ok]) => !ok)?.[1] ?? null;
}

export const hasText = (value: string) => value.trim() !== '';

/** Valor mascarado maior que zero. */
export const isPositiveMoney = (value: string) =>
  parseMoneyInput(value, { allowZero: false }) !== null;

/** Inteiro em `[min, max]`; vazio vale quando `optional`. */
export function isIntegerIn(value: string, min: number, max: number, optional = false) {
  if (value.trim() === '') return optional;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max;
}

/** Dia do mês opcional (1 a 31). */
export const isOptionalDay = (value: string) => isIntegerIn(value, 1, 31, true);
