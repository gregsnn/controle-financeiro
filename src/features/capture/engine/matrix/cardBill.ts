import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const B = 'cardBill' as const;

export const CARD_BILL_EXAMPLES: CaptureExample[] = [
  e('nubank 2539 vence 12', B, 'fatura com vencimento', {
    expected: { amount: 2539, card: 'nubank', date: '2026-12-12' },
    tags: ['date'],
  }),
  e('fatura itau 1200 vence 10', B, 'fatura itaú', {
    expected: { amount: 1200, card: 'itau', date: '2026-12-10' },
    tags: ['date'],
  }),
  e('fatura inter 845,30', B, 'fatura com centavos', {
    expected: { amount: 845.3, card: 'inter' },
  }),
  e('fatura c6 1.980,45 vence 20', B, 'fatura c6', {
    expected: { amount: 1980.45, card: 'c6', date: '2026-12-20' },
    tags: ['date'],
  }),
  e('fatura nubank 3k', B, 'k', { expected: { amount: 3000, card: 'nubank' } }),
  e('fatura do nu 760', B, 'apelido nu', { expected: { amount: 760, card: 'nubank' } }),
  e('fatura itaú 2.100 vencimento 10', B, 'vencimento por extenso', {
    expected: { amount: 2100, card: 'itau', date: '2026-12-10' },
    tags: ['date'],
  }),
  e('fatura inter 530 vence dia 8', B, 'vence dia', {
    expected: { amount: 530, card: 'inter', date: '2026-12-08' },
    tags: ['date'],
  }),
  e('fatura nubank 1.234,56 vence 12', B, 'milhar', {
    expected: { amount: 1234.56, card: 'nubank', date: '2026-12-12' },
    tags: ['date'],
  }),
  e('fatura c6 900 reais', B, 'reais', { expected: { amount: 900, card: 'c6' } }),
  e('fatura do cartao itau 640,10', B, 'fatura do cartão', {
    expected: { amount: 640.1, card: 'itau' },
  }),
  e('fatura inter 1500 vence 08/12', B, 'vence dd/mm', {
    expected: { amount: 1500, card: 'inter', date: '2026-12-08' },
    tags: ['date'],
  }),
];
