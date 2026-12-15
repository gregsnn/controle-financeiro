import { normalizeCaptureText } from './tokenizer';
import type { CaptureContext, CaptureDraft, CapturePaymentTarget } from './types';

/** Palavras que não identificam o item ("recebi 1200 do freela" → "freela"). */
const NOISE = new Set([
  'recebi',
  'recebido',
  'recebida',
  'caiu',
  'entrou',
  'pagamento',
  'paguei',
  'conta',
  'meu',
  'minha',
  'mes',
  'todo',
  'dia',
  'reais',
  'pix',
  'boleto',
  'debito',
  'cartao',
  'credito',
]);

function significantTokens(value: string): string[] {
  return normalizeCaptureText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((token) => token.length >= 3 && !/^\d+$/.test(token) && !NOISE.has(token));
}

const contains = (whole: string[], part: string[]) =>
  part.length > 0 && part.every((token) => whole.includes(token));

/**
 * DADOS-02: a receita ou fixa que a frase descreve e que já existe no mês
 * ("salário 7500" com um Salário cadastrado; "recebi 1200 do freela" com "Freela site").
 * Sem isso, a frase mais natural para "caiu o salário" criava um segundo Salário.
 */
export function findExistingCommitment(
  draft: CaptureDraft,
  context: CaptureContext
): CapturePaymentTarget | null {
  if (draft.intent !== 'revenue' && draft.intent !== 'fixedExpense') return null;
  const words = significantTokens(String(draft.fields.description || draft.rawText));
  if (words.length === 0) return null;
  const candidates = (context.paymentTargets ?? []).filter(
    (target) => target.type === draft.intent
  );
  const scored = candidates
    .map((target) => {
      const label = significantTokens(target.label);
      const exact = label.length === words.length && contains(label, words);
      const match = exact || contains(label, words) || contains(words, label);
      return { target, match, exact };
    })
    .filter((item) => item.match);
  return (scored.find((item) => item.exact) ?? scored[0])?.target ?? null;
}
