import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const P = 'markAsPaid' as const;

export const MARK_AS_PAID_EXAMPLES: CaptureExample[] = [
  e('paguei nubank', P, 'baixa de fatura'),
  e('paguei luz', P, 'baixa por descrição com alvo cadastrado'),
  e('luz 180 paga', P, 'luz paga com valor', { expected: { amount: 180 } }),
  e('salário caiu 7500', P, 'receita recebida', { expected: { amount: 7500 } }),
  e('paguei a fatura do itau', P, 'fatura do itaú'),
  e('internet paga', P, 'internet paga'),
  e('paguei inter 845,30', P, 'fatura inter com valor', { expected: { amount: 845.3 } }),
  e('c6 paga', P, 'fatura c6 paga'),
  e('quitei nubank', P, 'quitei'),
  e('internet 99,90 paga ontem', P, 'baixa com data', {
    expected: { amount: 99.9, date: '2026-12-13' },
    tags: ['date'],
  }),
  e('baixei a luz', P, 'baixei'),
  e('paguei', P, 'baixa sem alvo nem valor', { requiresReview: true }),
  e('paguei a conta de agua', P, 'sem alvo cadastrado', { requiresReview: true }),
];
