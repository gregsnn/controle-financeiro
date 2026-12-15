import { ALL_BANK_NICKNAMES } from './bankWords';
import { WEEKDAY_WORDS } from './dateParser';
import { PAYMENT_STATUS_WORDS } from './paymentLanguage';

/** Palavras que nunca fazem parte do nome de um produto/modelo ao redor de um número. */
export const AMOUNT_NOISE_WORDS = [
  'anteontem',
  'hoje',
  'ontem',
  'amanha',
  'feira',
  'fixa',
  'fixo',
  'mensal',
  'recorrente',
  'real',
  'reais',
  'mil',
  'k',
  'r',
  'rs',
  'vr',
  'va',
  'vale',
  'nu',
  'inter',
  'c6',
  'dinheiro',
  'especie',
  'cash',
  'credito',
  'gastei',
  'pet',
  ...WEEKDAY_WORDS,
  ...ALL_BANK_NICKNAMES,
  ...PAYMENT_STATUS_WORDS,
];
