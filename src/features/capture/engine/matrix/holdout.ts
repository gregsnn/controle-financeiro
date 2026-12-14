import type { CaptureExample } from '../types';
import { example as e } from './helpers';

// Escrito depois das correções dos parsers; não usar para ajustar heurísticas.
export const HOLDOUT_EXAMPLES: CaptureExample[] = [
  e('pizza 72 c6 ontem', 'variableExpense', 'pizza ontem', {
    expected: { amount: 72, card: 'c6', date: '2026-12-13', category: 'alimentacao' },
  }),
  e('uber 18,5 pix', 'variableExpense', 'corrida', {
    expected: { amount: 18.5, paymentMethod: 'pix', category: 'transporte' },
  }),
  e('mercado 340 itau', 'variableExpense', 'mercado', {
    expected: { amount: 340, card: 'itau', category: 'casa' },
  }),
  e('remedio 29,90 hoje', 'variableExpense', 'remédio hoje', {
    expected: { amount: 29.9, date: '2026-12-14', category: 'saude' },
  }),
  e('lanche 17 vr dia 9', 'variableExpense', 'lanche dia 9', {
    expected: { amount: 17, date: '2026-12-09', category: 'alimentacao' },
  }),
  e('gasolina 1.050 inter', 'variableExpense', 'milhar sem centavos', {
    expected: { amount: 1050, card: 'inter', category: 'transporte' },
  }),
  e('internet 130 todo mes dia 12 itau', 'fixedExpense', 'internet fixa', {
    expected: { amount: 130, date: '2026-12-12', card: 'itau', category: 'telefone' },
  }),
  e('academia 110 mensal dia 6', 'fixedExpense', 'academia', {
    expected: { amount: 110, date: '2026-12-06' },
  }),
  e('hbo 34,90 todo mes dia 19 nubank', 'fixedExpense', 'streaming sem léxico', {
    expected: { amount: 34.9, date: '2026-12-19', card: 'nubank' },
  }),
  e('monitor 1200 6x nubank', 'installment', 'monitor', {
    expected: { amount: 1200, card: 'nubank', totalInstallments: 6 },
  }),
  e('mochila 3x de 90 c6', 'installment', 'mochila', {
    expected: { amount: 90, card: 'c6', totalInstallments: 3 },
  }),
  e('viagem 3.600 em 12x itau', 'installment', 'viagem', {
    expected: { amount: 3600, card: 'itau', totalInstallments: 12, category: 'lazer' },
  }),
  e('cama 2k em 8 vezes inter', 'installment', 'cama', {
    expected: { amount: 2000, card: 'inter', totalInstallments: 8 },
  }),
  e('recebi 540 pix ontem', 'revenue', 'recebi ontem', {
    expected: { amount: 540, paymentMethod: 'pix', date: '2026-12-13' },
  }),
  e('freela 950 dia 22', 'revenue', 'freela dia 22', {
    expected: { amount: 950, date: '2026-12-22' },
  }),
  e('salario 6.800 todo dia 5', 'revenue', 'salário milhar', {
    expected: { amount: 6800, date: '2026-12-05' },
  }),
  e('fatura nubank 1.870,20 vence 12', 'cardBill', 'fatura nubank', {
    expected: { amount: 1870.2, card: 'nubank', date: '2026-12-12' },
  }),
  e('fatura c6 640 vence 20', 'cardBill', 'fatura c6', {
    expected: { amount: 640, card: 'c6', date: '2026-12-20' },
  }),
  e('paguei inter', 'markAsPaid', 'baixa de fatura'),
  e('internet paga', 'markAsPaid', 'baixa de internet'),
  e('quitei a fatura do itau', 'markAsPaid', 'quitei fatura'),
  e('cartao 90', 'unknown', 'cartão sem nome', { requiresReview: true }),
  e('teste', 'unknown', 'texto solto', { requiresReview: true }),
];
