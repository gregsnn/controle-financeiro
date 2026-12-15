import type { CardBillItem } from '../../../shared/domain/types';
import { ALL_BANK_NICKNAMES, KNOWN_BANKS, cardWords } from './bankWords';
import { weekdayAt } from './dateParser';
import { PAYMENT_FILLER_WORDS, PAYMENT_STATUS_WORDS } from './paymentLanguage';
import { PAYMENT_ALIASES } from './paymentParser';
import { normalizeCaptureText, tokenizeCaptureText } from './tokenizer';

const IGNORED_WORDS = new Set([
  'r',
  'rs',
  'dia',
  'vence',
  'vencimento',
  'o',
  'a',
  'todo',
  'mes',
  'mensal',
  'recorrente',
  'fixo',
  'fixa',
  'em',
  'de',
  'do',
  'da',
  'no',
  'na',
  'comprei',
  'comprado',
  'comprada',
  'compra',
  'fiz',
  'parcela',
  'parcelas',
  'parcelado',
  'parcelada',
  'vezes',
  'janeiro',
  'jan',
  'fevereiro',
  'fev',
  'marco',
  'mar',
  'abril',
  'abr',
  'maio',
  'mai',
  'junho',
  'jun',
  'julho',
  'jul',
  'agosto',
  'ago',
  'setembro',
  'set',
  'outubro',
  'out',
  'novembro',
  'nov',
  'dezembro',
  'dez',
  'pix',
  'debito',
  'boleto',
  'cartao',
  'credito',
  'recebi',
  'hoje',
  'ontem',
  'anteontem',
  'amanha',
  'feira',
  'passada',
  'passado',
  'reais',
  'real',
  'mil',
  // "gastei 50 no ifood" → "iFood" (DADOS-11).
  'gastei',
  'gastamos',
  'gastou',
  'paguei',
  'pelo',
  'pela',
  'num',
  'numa',
  'pra',
  'para',
  ...Object.keys(PAYMENT_ALIASES).map((word) => word.replace(/[^\w]/g, '')),
  ...ALL_BANK_NICKNAMES,
  ...Object.keys(KNOWN_BANKS),
  ...PAYMENT_FILLER_WORDS,
  ...PAYMENT_STATUS_WORDS,
]);

function isNumericToken(value: string) {
  if (/^\d+x$/i.test(value.replace(/[^\dx]/gi, ''))) return true;
  if (/[a-zA-Z]/.test(value) && /\d/.test(value)) return false;
  const cleaned = value.replace(/^[^\d]+|[^\dx]+$/g, '');
  return (
    // "12.345,67" e "1.500,00": milhar com ponto (senão sobrava "1234567" na descrição).
    /^\d{1,3}(?:\.\d{3})+(?:,\d+)?x?$/.test(cleaned) ||
    /^\d+(?:[.,]\d+)?x?$/.test(cleaned) ||
    /^\d+\/\d+$/.test(cleaned) ||
    // Data com ano ("5/12/2026", "05/12/26") sai inteira da descrição (DADOS-06).
    /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(cleaned)
  );
}

function isModelNumberToken(tokens: ReturnType<typeof tokenizeCaptureText>, index: number) {
  const token = tokens[index];
  if (!/^\d+$/.test(token.normalized)) return false;

  const previous = tokens[index - 1]?.normalized.replace(/[^\w]/g, '');
  const next = tokens[index + 1]?.normalized.replace(/[^\w]/g, '');
  return Boolean(
    previous &&
    next &&
    /^[a-zA-Z]+$/.test(previous) &&
    /^[a-zA-Z]+$/.test(next) &&
    !IGNORED_WORDS.has(previous) &&
    !IGNORED_WORDS.has(next)
  );
}

/** Marcas com a grafia delas ("ifood" → "iFood"); o resto fica como foi escrito. */
const BRAND_CASE: Record<string, string> = {
  ifood: 'iFood',
  iphone: 'iPhone',
  ipad: 'iPad',
  imac: 'iMac',
  ipva: 'IPVA',
  iptu: 'IPTU',
  hbo: 'HBO',
};

function brandCase(word: string): string {
  return BRAND_CASE[normalizeCaptureText(word)] ?? word;
}

export function parseDescription(input: string, cards: CardBillItem[]): string | null {
  const cardTerms = new Set([
    ...cards.flatMap((card) => [normalizeCaptureText(card.id), normalizeCaptureText(card.name)]),
    ...cardWords(cards),
  ]);
  const tokens = tokenizeCaptureText(input);
  const descriptionTokens: string[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const normalized = token.normalized.replace(/[^\w]/g, '');
    const previous = tokens[index - 1]?.normalized;
    if (previous === 'dia' || previous === 'vence') continue;
    if (IGNORED_WORDS.has(normalized)) continue;
    if (weekdayAt(tokens, index) !== null) continue;
    if (isNumericToken(token.normalized) && !isModelNumberToken(tokens, index)) continue;
    if (cardTerms.has(normalized)) continue;
    descriptionTokens.push(token.raw.replace(/[^\p{L}\p{N}\s-]/gu, ''));
  }

  const description = descriptionTokens.map(brandCase).join(' ').trim();
  return description || null;
}
