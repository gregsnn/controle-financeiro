import { moneyInputFormatter } from './currency';

interface FormatOptions {
  hideNonPositive?: boolean;
}

interface ParseOptions {
  allowZero?: boolean;
}

export function formatMoneyInput(value: unknown, options: FormatOptions = {}): string {
  const { hideNonPositive = false } = options;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '';
  if (hideNonPositive && parsed <= 0) return '';
  return moneyInputFormatter.format(parsed);
}

export function applyMoneyMask(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  const parsed = Number(digits) / 100;
  return moneyInputFormatter.format(parsed);
}

/**
 * A máscara de centavos cresce da direita para a esquerda (zeros à esquerda somem,
 * separadores mudam), então só a contagem de dígitos à direita do cursor é estável.
 */
function caretBeforeTrailingDigits(value: string, trailingDigits: number) {
  if (trailingDigits <= 0) return value.length;

  let seenDigits = 0;
  for (let index = value.length - 1; index >= 0; index -= 1) {
    if (/\d/.test(value[index])) {
      seenDigits += 1;
      if (seenDigits === trailingDigits) return index;
    }
  }
  return value.search(/\d/) >= 0 ? value.search(/\d/) : 0;
}

function restoreInputCaret(input: HTMLInputElement, caret: number) {
  window.requestAnimationFrame(() => {
    if (document.activeElement !== input) return;
    input.setSelectionRange(caret, caret);
  });
}

export function applyMoneyMaskPreservingCaret(input: HTMLInputElement): string {
  const rawValue = input.value;
  const selectionStart = input.selectionStart ?? rawValue.length;
  const digitsAfterCaret = rawValue.slice(selectionStart).replace(/\D/g, '').length;
  const masked = applyMoneyMask(rawValue);
  const nextCaret = caretBeforeTrailingDigits(masked, digitsAfterCaret);

  restoreInputCaret(input, nextCaret);
  return masked;
}

export function parseMoneyInput(maskedValue: unknown, options: ParseOptions = {}): number | null {
  const { allowZero = true } = options;
  if (maskedValue === null || maskedValue === undefined || maskedValue === '') return null;

  const normalized = String(maskedValue).replace(/\./g, '').replace(',', '.');
  const parsed = Number(normalized);

  if (!Number.isFinite(parsed)) return null;
  if (!allowZero && parsed <= 0) return null;
  if (allowZero && parsed < 0) return null;
  return parsed;
}
