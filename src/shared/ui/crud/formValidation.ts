import { moneyProblem, type MoneyProblem } from '../../lib/format/moneyInput';

/** Mensagens das pendências mais comuns dos formulários de CRUD. */
export const FORM_MESSAGES = {
  name: 'Escreva um nome.',
  description: 'Escreva o que foi o gasto.',
  amount: 'Informe um valor maior que zero.',
  amountNegative: 'O valor não pode ser negativo. Digite sem o sinal de menos.',
  amountTooLarge: 'Valor acima de R$ 1.000.000,00. Confira os zeros.',
  amountInvalid: 'Não entendi o valor. Use vírgula para os centavos, como 25,90.',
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

/** Valor maior que zero, dentro do limite e sem sinal de menos. */
export const isPositiveMoney = (value: string) =>
  moneyProblem(value, { allowZero: false }) === null;

const MONEY_MESSAGES: Record<MoneyProblem, string> = {
  empty: FORM_MESSAGES.amount,
  zero: FORM_MESSAGES.amount,
  negative: FORM_MESSAGES.amountNegative,
  tooLarge: FORM_MESSAGES.amountTooLarge,
  invalid: FORM_MESSAGES.amountInvalid,
};

/** Mensagem do problema do valor digitado (negativo, grande demais...) ou `null`. */
export function moneyMessage(value: string, options: { allowZero?: boolean } = {}) {
  const problem = moneyProblem(value, { allowZero: false, ...options });
  return problem ? MONEY_MESSAGES[problem] : null;
}

/** Item de `firstPending` para um campo de valor obrigatório. */
export const moneyCheck = (value: string) => {
  const message = moneyMessage(value);
  return [message === null, message ?? ''] as const;
};

/** Inteiro em `[min, max]`; vazio vale quando `optional`. */
export function isIntegerIn(value: string, min: number, max: number, optional = false) {
  if (value.trim() === '') return optional;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max;
}

/** Dia do mês opcional (1 a 31). */
export const isOptionalDay = (value: string) => isIntegerIn(value, 1, 31, true);
