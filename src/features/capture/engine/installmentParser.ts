import { normalizeCaptureText, tokenizeCaptureText } from './tokenizer';

export interface ParsedInstallment {
  totalInstallments: number;
  currentInstallment?: number;
  amount?: number;
  amountRole?: 'installmentValue' | 'totalAmount';
  raw: string;
}

const AMOUNT_PATTERN =
  '\\d{1,3}(?:\\.\\d{3})+(?:,\\d{2})?|\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+[,.]\\d{2}|\\d+';

function parseInstallmentAmount(raw: string): number | null {
  const match = raw.match(new RegExp(`(?:R\\$\\s*)?(${AMOUNT_PATTERN})`, 'i'));
  if (!match) return null;

  const isThousands = /^\d{1,3}(?:\.\d{3})+$/.test(match[1]);
  const value = Number(
    match[1].includes(',') || isThousands ? match[1].replace(/\./g, '').replace(',', '.') : match[1]
  );
  return Number.isFinite(value) && value > 0 ? value : null;
}

export interface InstallmentOptions {
  /** Há cartão identificado na frase (reforça "2/10" como parcela). `undefined` = desconhecido. */
  hasCard?: boolean;
}

const INSTALLMENT_CUE = /\b(parcela|parcelas|parcelado|parcelada|prestacao|prestacoes)\b/;

/**
 * "a/b" pode ser parcela (2/10) ou data (10/12). É parcela quando há palavra de parcela,
 * quando b > 12 (não é mês) ou quando a < b sem zero à esquerda e com cartão na frase.
 */
export function isInstallmentRatio(
  normalized: string,
  match: RegExpMatchArray,
  options: InstallmentOptions = {}
): boolean {
  const index = match.index ?? 0;
  const before = normalized.slice(0, index);
  const after = normalized.slice(index + match[0].length);
  if (after.startsWith('/')) return false;
  if (/(?:dia|vence|vencimento|em|ate|venceu)\s*$/.test(before)) return false;
  const [first, second] = [Number(match[1]), Number(match[2])];
  if (/^0\d/.test(match[1]) || /^0\d/.test(match[2])) return false;
  if (first > second || first < 1) return false;
  if (INSTALLMENT_CUE.test(normalized)) return true;
  if (second > 12) return true;
  // Sem informação de cartão (chamada direta), mantém a leitura clássica "4/6" = parcela.
  return options.hasCard ?? true;
}

export function parseInstallment(
  input: string,
  options: InstallmentOptions = {}
): ParsedInstallment | null {
  const normalized = normalizeCaptureText(input);

  const installmentValueMatch = normalized.match(
    new RegExp(`\\b(\\d{1,2})\\s*x\\s*(?:de|por|a)\\s*((?:r\\$\\s*)?(?:${AMOUNT_PATTERN}))\\b`)
  );
  if (installmentValueMatch) {
    return {
      totalInstallments: Number(installmentValueMatch[1]),
      amount: parseInstallmentAmount(installmentValueMatch[2]) || undefined,
      amountRole: 'installmentValue',
      raw: installmentValueMatch[0],
    };
  }

  const totalAmountMatch = normalized.match(
    new RegExp(
      `\\b((?:r\\$\\s*)?(?:${AMOUNT_PATTERN}))\\s*(?:em|parcelado\\s+em)\\s*(\\d{1,2})\\s*x\\b`
    )
  );
  if (totalAmountMatch && parseInstallmentAmount(totalAmountMatch[1])) {
    return {
      totalInstallments: Number(totalAmountMatch[2]),
      amount: parseInstallmentAmount(totalAmountMatch[1]) || undefined,
      amountRole: 'totalAmount',
      raw: totalAmountMatch[0],
    };
  }

  const ratioMatch = normalized.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (ratioMatch && isInstallmentRatio(normalized, ratioMatch, options)) {
    return {
      currentInstallment: Number(ratioMatch[1]),
      totalInstallments: Number(ratioMatch[2]),
      raw: ratioMatch[0],
    };
  }

  const tokens = tokenizeCaptureText(input);
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const directMatch = token.normalized.match(/^(\d{1,2})x$/);
    if (directMatch) {
      return { totalInstallments: Number(directMatch[1]), raw: token.raw };
    }

    const next = tokens[index + 1]?.normalized;
    if (next === 'vezes' && /^\d{1,2}$/.test(token.normalized)) {
      return { totalInstallments: Number(token.normalized), raw: `${token.raw} vezes` };
    }
  }

  return null;
}
