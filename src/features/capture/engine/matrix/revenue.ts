import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const R = 'revenue' as const;

export const REVENUE_EXAMPLES: CaptureExample[] = [
  e('salario 5000 todo dia 5', R, 'salário recorrente', {
    expected: { amount: 5000, date: '2026-12-05' },
    tags: ['date'],
  }),
  e('freela 1200 dia 18', R, 'freela com dia', {
    expected: { amount: 1200, date: '2026-12-18' },
    tags: ['date'],
  }),
  e('recebi 300 do joao pix', R, 'recebi', { expected: { amount: 300, paymentMethod: 'pix' } }),
  e('recebi 450 de aluguel', R, 'aluguel recebido', { expected: { amount: 450 } }),
  e('freela 800 pix', R, 'freela pix', { expected: { amount: 800, paymentMethod: 'pix' } }),
  e('recebi 1.200,50 freela', R, 'milhar com centavos', { expected: { amount: 1200.5 } }),
  e('recebi 2k de freela', R, 'k', { expected: { amount: 2000 } }),
  e('salario 7.500 dia 5', R, 'salário com milhar', {
    expected: { amount: 7500, date: '2026-12-05' },
    tags: ['date'],
  }),
  e('recebi 120 ontem pix', R, 'recebi ontem', {
    expected: { amount: 120, date: '2026-12-13', paymentMethod: 'pix' },
    tags: ['date'],
  }),
  e('freela 600 hoje', R, 'freela hoje', {
    expected: { amount: 600, date: '2026-12-14' },
    tags: ['date'],
  }),
  e('recebi 90 reais da maria', R, 'reais', { expected: { amount: 90 } }),
  e('renda extra 350 pix', R, 'renda extra', { expected: { amount: 350, paymentMethod: 'pix' } }),
  e('recebi 1500 dia 10/12', R, 'recebi dd/mm', {
    expected: { amount: 1500, date: '2026-12-10' },
    tags: ['date'],
  }),
  e('freela site 2.800 dia 20', R, 'freela de site', {
    expected: { amount: 2800, date: '2026-12-20' },
    tags: ['date'],
  }),
  e('recebi 75 pix anteontem', R, 'anteontem', {
    expected: { amount: 75, date: '2026-12-12', paymentMethod: 'pix' },
    tags: ['date'],
  }),
  e('salario 4200 todo mes dia 1', R, 'salário todo mês', {
    expected: { amount: 4200, date: '2026-12-01' },
    tags: ['date'],
  }),
  e('recebi 200 de reembolso', R, 'reembolso', { expected: { amount: 200 } }),
  e('freela logo 450,00', R, 'freela logo', { expected: { amount: 450 } }),
  e('recebi 3 mil do cliente', R, 'mil por extenso', { expected: { amount: 3000 } }),
  e('recebi 60 pix', R, 'recebi curto', { expected: { amount: 60, paymentMethod: 'pix' } }),
];
