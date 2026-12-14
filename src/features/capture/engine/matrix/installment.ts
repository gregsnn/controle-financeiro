import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const I = 'installment' as const;

export const INSTALLMENT_EXAMPLES: CaptureExample[] = [
  e('mercado 230 nubank 3x', I, 'total e 3x', {
    expected: { amount: 230, card: 'nubank', totalInstallments: 3, category: 'casa' },
  }),
  e('geladeira 2400 10x itau', I, 'geladeira', {
    expected: { amount: 2400, card: 'itau', totalInstallments: 10 },
  }),
  e('tenis 3x de 50 nubank', I, 'valor da parcela', {
    expected: { amount: 50, card: 'nubank', totalInstallments: 3 },
  }),
  e('celular 2.999,90 em 10 vezes inter', I, 'em 10 vezes', {
    expected: { amount: 2999.9, card: 'inter', totalInstallments: 10 },
  }),
  e('sofa 1800 em 6x c6', I, 'em 6x', {
    expected: { amount: 1800, card: 'c6', totalInstallments: 6 },
  }),
  e('notebook 4500 12x nubank', I, 'notebook', {
    expected: { amount: 4500, card: 'nubank', totalInstallments: 12 },
  }),
  e('fone 3x de 89,90 itau', I, '3x de', {
    expected: { amount: 89.9, card: 'itau', totalInstallments: 3 },
  }),
  e('cadeira 600 parcelado em 3x inter', I, 'parcelado em', {
    expected: { amount: 600, card: 'inter', totalInstallments: 3 },
  }),
  e('tv 1k 5x c6', I, 'tv com k', { expected: { amount: 1000, card: 'c6', totalInstallments: 5 } }),
  e('geladeira 240 2/10 itau', I, 'parcela atual 2/10', {
    expected: { amount: 240, card: 'itau', totalInstallments: 10 },
  }),
  e('geladeria 2400 10x itau', I, 'erro de digitação', {
    expected: { amount: 2400, card: 'itau', totalInstallments: 10 },
  }),
  e('passagem 1.200 em 4x nubank', I, 'passagem', {
    expected: { amount: 1200, card: 'nubank', totalInstallments: 4 },
  }),
  e('curso 4x de 250 c6', I, 'curso', {
    expected: { amount: 250, card: 'c6', totalInstallments: 4, category: 'educacao' },
  }),
  e('airfryer 450 3x nu', I, 'apelido nu', {
    expected: { amount: 450, card: 'nubank', totalInstallments: 3 },
  }),
  e('colchao 2 mil 10x itaú', I, 'mil por extenso', {
    expected: { amount: 2000, card: 'itau', totalInstallments: 10 },
  }),
  e('oculos 890 em 5 vezes inter', I, 'óculos', {
    expected: { amount: 890, card: 'inter', totalInstallments: 5, category: 'saude' },
  }),
  e('mercado 230 3x', I, 'sem cartão', {
    expected: { amount: 230, totalInstallments: 3 },
    requiresReview: true,
  }),
  e('guarda roupa 1.350,00 em 9x nubank', I, 'centavos zerados', {
    expected: { amount: 1350, card: 'nubank', totalInstallments: 9 },
  }),
  e('iphone 18x de 400 c6', I, '18x de', {
    expected: { amount: 400, card: 'c6', totalInstallments: 18 },
  }),
  e('bike 1500 6x inter', I, 'bike', {
    expected: { amount: 1500, card: 'inter', totalInstallments: 6 },
  }),
  e('ração 220 3x de 73,33 nubank', I, 'parcela quebrada', {
    expected: { amount: 73.33, card: 'nubank', totalInstallments: 3, category: 'pet' },
  }),
  e('tenis 400 hoje 4x nubank', I, 'parcelado hoje', {
    expected: { amount: 400, card: 'nubank', totalInstallments: 4, date: '2026-12-14' },
    tags: ['date'],
  }),
];
