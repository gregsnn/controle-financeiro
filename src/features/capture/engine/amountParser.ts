import { AMOUNT_NOISE_WORDS } from './lexicon';
import { tokenizeCaptureText } from './tokenizer';

export interface ParsedAmount {
  amount: number;
  raw: string;
  /** "-50": estorno/crédito não é gasto; a captura recusa em vez de gravar 50 positivo. */
  negative?: boolean;
}

const isNegativeToken = (raw: string) => /^[-−–]\s*(?:r\$\s*)?\d/i.test(raw);

function parseNumericValue(raw: string): number | null {
  const cleaned = raw.replace(/[^\d,.]/g, '');
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  const isThousandsOnly = !hasComma && /^\d{1,3}(?:\.\d{3})+$/.test(cleaned);
  const normalized =
    hasComma && hasDot
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : hasComma
        ? cleaned.replace(',', '.')
        : isThousandsOnly
          ? cleaned.replace(/\./g, '')
          : cleaned;
  const value = Number(normalized);

  return Number.isFinite(value) && value > 0 ? value : null;
}

const MODEL_CONTEXT_STOP_WORDS = new Set([
  'a',
  'as',
  'banrisul',
  'banco',
  'boleto',
  'bradesco',
  'c6',
  'cartao',
  'de',
  'debito',
  'dia',
  'do',
  'em',
  'itau',
  'mes',
  'na',
  'no',
  'nubank',
  'o',
  'os',
  'pix',
  'santander',
  'sicredi',
  'todo',
  'vence',
  'vencimento',
  'vezes',
  ...AMOUNT_NOISE_WORDS,
]);

function looksLikeModelWord(value?: string) {
  const cleaned = value?.replace(/[^\w]/g, '');
  return Boolean(cleaned && /^[a-zA-Z]+$/.test(cleaned) && !MODEL_CONTEXT_STOP_WORDS.has(cleaned));
}

export function parseAmount(input: string): ParsedAmount | null {
  const tokens = tokenizeCaptureText(input);

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const previous = tokens[index - 1]?.normalized;
    const next = tokens[index + 1]?.normalized;
    const kMatch = token.raw.match(/^(?:r\$\s*)?(\d+(?:[.,]\d+)?)k$/i);
    if (kMatch) {
      const base = parseNumericValue(kMatch[1]);
      if (base !== null) return { amount: Math.round(base * 1000 * 100) / 100, raw: token.raw };
    }
    if (/[a-zA-Z]/.test(token.raw) && /\d/.test(token.raw) && !/^r\$?\d/i.test(token.raw)) {
      continue;
    }
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(token.normalized)) continue;
    if (
      /^\d+$/.test(token.normalized) &&
      looksLikeModelWord(previous) &&
      looksLikeModelWord(next)
    ) {
      continue;
    }
    if (previous === 'dia' || previous === 'vence' || next === 'vezes') continue;
    if (
      /^\d+x$/.test(token.normalized) ||
      /^\d+\/\d+$/.test(token.normalized) ||
      /\d+x\d+/i.test(token.normalized)
    ) {
      continue;
    }

    const amount = parseNumericValue(token.raw);
    if (amount !== null) {
      const multiplier = next === 'mil' ? 1000 : 1;
      return isNegativeToken(token.raw)
        ? { amount: amount * multiplier, raw: token.raw, negative: true }
        : { amount: amount * multiplier, raw: token.raw };
    }
  }

  return null;
}
