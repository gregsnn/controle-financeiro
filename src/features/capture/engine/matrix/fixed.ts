import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const F = 'fixedExpense' as const;

export const FIXED_EXAMPLES: CaptureExample[] = [
  e('internet 120 todo mes dia 10', F, 'internet recorrente', {
    expected: { amount: 120, date: '2026-12-10', category: 'telefone' },
    tags: ['date'],
  }),
  e('aluguel 1800 fixo dia 5', F, 'aluguel fixo', {
    expected: { amount: 1800, date: '2026-12-05', category: 'aluguel' },
    tags: ['date'],
  }),
  e('netflix 55,90 mensal dia 20 nubank', F, 'streaming mensal', {
    expected: { amount: 55.9, date: '2026-12-20', card: 'nubank', category: 'streaming' },
    tags: ['date'],
  }),
  e('academia 99 todo mes dia 8', F, 'academia', {
    expected: { amount: 99, date: '2026-12-08' },
    tags: ['date'],
  }),
  e('condominio 650 mensal dia 10', F, 'condomínio', {
    expected: { amount: 650, date: '2026-12-10', category: 'aluguel' },
    tags: ['date'],
  }),
  e('plano de saude 480 todo mes dia 12', F, 'plano de saúde', {
    expected: { amount: 480, date: '2026-12-12', category: 'seguro' },
    tags: ['date'],
  }),
  e('spotify 21,90 mensal', F, 'sem dia', {
    expected: { amount: 21.9, category: 'streaming' },
    requiresReview: true,
  }),
  e('agua 90 fixa dia 18', F, 'conta de água', {
    expected: { amount: 90, date: '2026-12-18' },
    tags: ['date'],
  }),
  e('celular 70 todo mes dia 25 pix', F, 'celular', {
    expected: { amount: 70, date: '2026-12-25', paymentMethod: 'pix', category: 'telefone' },
    tags: ['date'],
  }),
  e('luz 180 todo mes dia 15', F, 'luz', {
    expected: { amount: 180, date: '2026-12-15' },
    tags: ['date'],
  }),
  e('seguro do carro 230 mensal dia 3', F, 'seguro', {
    expected: { amount: 230, date: '2026-12-03', category: 'seguro' },
    tags: ['date'],
  }),
  e('disney 33,90 todo mes dia 22 itau', F, 'streaming no itaú', {
    expected: { amount: 33.9, date: '2026-12-22', card: 'itau', category: 'streaming' },
    tags: ['date'],
  }),
  e('escola 1.250 mensal dia 7', F, 'mensalidade com milhar', {
    expected: { amount: 1250, date: '2026-12-07', category: 'educacao' },
    tags: ['date'],
  }),
  e('internet 99,90 todo mes dia 1 inter', F, 'internet no inter', {
    expected: { amount: 99.9, date: '2026-12-01', card: 'inter', category: 'telefone' },
    tags: ['date'],
  }),
  e('terapia 200 fixo dia 14', F, 'terapia', {
    expected: { amount: 200, date: '2026-12-14', category: 'saude' },
    tags: ['date'],
  }),
  e('pensao 900 todo mes dia 6 pix', F, 'pensão', {
    expected: { amount: 900, date: '2026-12-06', paymentMethod: 'pix' },
    tags: ['date'],
  }),
  e('diarista 400 mensal dia 28', F, 'diarista', {
    expected: { amount: 400, date: '2026-12-28' },
    tags: ['date'],
  }),
  e('amazon prime 14,90 mensal dia 9 c6', F, 'prime', {
    expected: { amount: 14.9, date: '2026-12-09', card: 'c6', category: 'streaming' },
    tags: ['date'],
  }),
  e('gas 110 todo mes dia 17', F, 'gás', {
    expected: { amount: 110, date: '2026-12-17' },
    tags: ['date'],
  }),
  e('mensalidade pet plano 85 todo mes dia 4', F, 'plano pet', {
    expected: { amount: 85, date: '2026-12-04' },
    tags: ['date'],
  }),
];
