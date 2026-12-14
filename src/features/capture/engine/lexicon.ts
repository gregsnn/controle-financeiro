import { PAYMENT_STATUS_WORDS } from './paymentLanguage';

/** Palavras que nunca fazem parte do nome de um produto/modelo ao redor de um número. */
export const AMOUNT_NOISE_WORDS = [
  'anteontem',
  'hoje',
  'ontem',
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
  'nu',
  'inter',
  'c6',
  'dinheiro',
  'pet',
  ...PAYMENT_STATUS_WORDS,
];
