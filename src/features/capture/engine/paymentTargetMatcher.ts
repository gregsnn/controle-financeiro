import { normalizeCaptureText } from './tokenizer';
import type { CaptureContext, CapturePaymentTarget } from './types';

const words = (value: string) =>
  normalizeCaptureText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** O rótulo aparece na frase como palavras inteiras, em sequência ("inter" não casa "internet"). */
function containsWords(input: string[], label: string[]): boolean {
  if (label.length === 0 || label.length > input.length) return false;
  for (let start = 0; start + label.length <= input.length; start += 1) {
    if (label.every((word, index) => input[start + index] === word)) return true;
  }
  return false;
}

export interface PaymentTargetMatch {
  target: CapturePaymentTarget | null;
  /** Dois alvos de tipos diferentes casaram igualmente bem: vai para a conferência. */
  ambiguous: boolean;
}

/**
 * DADOS-04: o alvo de "paguei …" é o item cujo nome aparece inteiro na frase. Entre vários,
 * vence o nome mais longo (mais específico); empate entre tipos diferentes (conta e cartão
 * com o mesmo nome) não escolhe sozinho.
 */
export function findPaymentTarget(input: string, context: CaptureContext): PaymentTargetMatch {
  const inputWords = words(input);
  const scored = (context.paymentTargets || [])
    .map((target) => {
      const label = words(target.label);
      return containsWords(inputWords, label) ? { target, score: label.join(' ').length } : null;
    })
    .filter((item): item is { target: CapturePaymentTarget; score: number } => item !== null)
    .sort((a, b) => b.score - a.score);
  if (scored.length === 0) return { target: null, ambiguous: false };
  const [best, second] = scored;
  if (second && second.score === best.score && second.target.type !== best.target.type) {
    return { target: null, ambiguous: true };
  }
  return { target: best.target, ambiguous: false };
}

export function matchPaymentTarget(input: string, context: CaptureContext) {
  return findPaymentTarget(input, context).target ?? undefined;
}
