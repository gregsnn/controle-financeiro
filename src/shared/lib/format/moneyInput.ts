import { moneyInputFormatter } from './currency';

interface FormatOptions {
  hideNonPositive?: boolean;
}

interface ParseOptions {
  allowZero?: boolean;
}

/**
 * Maior valor aceito num campo de valor (DADOS-35). Um zero a mais (R$ 999 bilhões)
 * bagunçava todos os números do mês sem aviso.
 */
export const MAX_MONEY = 1_000_000;

/** Por que o texto do campo de valor não vale (ou `null` quando vale). */
export type MoneyProblem = 'empty' | 'invalid' | 'negative' | 'zero' | 'tooLarge';

export function formatMoneyInput(value: unknown, options: FormatOptions = {}): string {
  const { hideNonPositive = false } = options;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '';
  if (hideNonPositive && parsed <= 0) return '';
  return moneyInputFormatter.format(parsed);
}

/**
 * Lê o texto do campo de valor como o "Anotar gasto" lê (DADOS-12): sem vírgula, reais
 * inteiros ("7500" = R$ 7.500,00); a vírgula separa os centavos ("10,5" = R$ 10,50);
 * ponto com 3 dígitos depois é milhar ("7.500"), com 1 ou 2 é centavo ("10.50").
 * Devolve o valor sem sinal e se havia sinal de menos; `null` quando não é um número.
 */
export function readMoneyText(value: unknown): { amount: number | null; negative: boolean } {
  let text = String(value ?? '')
    .trim()
    .replace(/^r\$/i, '')
    .replace(/\s+/g, '');
  const negative = text.includes('-');
  text = text.replace(/-/g, '');
  if (!text || !/^[\d.,]+$/.test(text) || !/\d/.test(text)) return { amount: null, negative };

  let integer: string;
  let decimals = '';
  const comma = text.lastIndexOf(',');
  if (comma >= 0) {
    integer = text.slice(0, comma);
    decimals = text.slice(comma + 1);
    if (decimals.includes('.') || integer.includes(',')) return { amount: null, negative };
    if (integer.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(integer)) {
      return { amount: null, negative };
    }
    integer = integer.replace(/\./g, '');
  } else if (text.includes('.')) {
    const parts = text.split('.');
    if (parts.length === 2 && parts[1].length >= 1 && parts[1].length <= 2) {
      [integer, decimals] = parts;
    } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
      integer = text.replace(/\./g, '');
    } else {
      return { amount: null, negative };
    }
  } else {
    integer = text;
  }
  if (decimals.length > 2 || !/^\d*$/.test(integer) || !/^\d*$/.test(decimals)) {
    return { amount: null, negative };
  }
  const amount = Number(`${integer || '0'}.${decimals || '0'}`);
  if (!Number.isFinite(amount)) return { amount: null, negative };
  return { amount: Math.round(amount * 100) / 100, negative };
}

/** O que há de errado com o texto do campo de valor, ou `null` quando está ok. */
export function moneyProblem(value: unknown, options: ParseOptions = {}): MoneyProblem | null {
  const { allowZero = true } = options;
  if (value === null || value === undefined || String(value).trim() === '') return 'empty';
  const { amount, negative } = readMoneyText(value);
  if (negative && amount !== 0) return 'negative';
  if (amount === null) return 'invalid';
  if (amount > MAX_MONEY) return 'tooLarge';
  if (!allowZero && amount <= 0) return 'zero';
  return null;
}

/**
 * Limpa o que foi digitado, sem reformatar enquanto a pessoa digita: ficam dígitos,
 * vírgula, ponto e o sinal de menos (que é recusado com aviso, não apagado em silêncio).
 */
export function applyMoneyMask(raw: unknown): string {
  return String(raw ?? '').replace(/[^\d.,-]/g, '');
}

function restoreInputCaret(input: HTMLInputElement, caret: number) {
  window.requestAnimationFrame(() => {
    if (document.activeElement !== input) return;
    input.setSelectionRange(caret, caret);
  });
}

/** Igual a `applyMoneyMask`, mantendo o cursor onde estava quando algo é removido. */
export function applyMoneyMaskPreservingCaret(input: HTMLInputElement): string {
  const rawValue = input.value;
  const cleaned = applyMoneyMask(rawValue);
  if (cleaned !== rawValue) {
    const selectionStart = input.selectionStart ?? rawValue.length;
    restoreInputCaret(input, applyMoneyMask(rawValue.slice(0, selectionStart)).length);
  }
  return cleaned;
}

/** Ao sair do campo: mostra como o valor foi entendido ("7500" → "7.500,00"). */
export function formatMoneyOnBlur(value: string): string {
  return moneyProblem(value) === null ? formatMoneyInput(readMoneyText(value).amount) : value;
}

export function parseMoneyInput(maskedValue: unknown, options: ParseOptions = {}): number | null {
  if (moneyProblem(maskedValue, options) !== null) return null;
  return readMoneyText(maskedValue).amount;
}
