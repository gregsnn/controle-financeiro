import { ALLOWED_PAYMENT_METHODS } from '../../../shared/domain/constants';
import type { CaptureContext } from './types';
import { CATEGORIES } from '../../../shared/ui/constants';

export const captureTestContext: CaptureContext = {
  currentMonthKey: '2026-05',
  cards: [
    { id: 'nubank', name: 'Nubank', dueDay: 12, closingDay: 6 },
    { id: 'itau', name: 'Itau', dueDay: 10, closingDay: 4 },
    { id: 'sicredi', name: 'Sicredi', dueDay: 5 },
  ],
  categories: CATEGORIES,
  paymentMethods: [...ALLOWED_PAYMENT_METHODS],
};

/** Contexto fixo da matriz de acurácia: hoje = 2026-12-14. */
export const captureMatrixContext: CaptureContext = {
  today: '2026-12-14',
  currentMonthKey: '2026-12',
  cards: [
    { id: 'nubank', name: 'Nubank', dueDay: 12, closingDay: 6 },
    { id: 'itau', name: 'Itaú', dueDay: 10, closingDay: 4 },
    { id: 'inter', name: 'Inter', dueDay: 8, closingDay: 2 },
    { id: 'c6', name: 'C6', dueDay: 20, closingDay: 14 },
  ],
  categories: {
    ...CATEGORIES,
    transporte: 'TRANSPORTE',
    alimentacao: 'ALIMENTAÇÃO',
    saude: 'SAÚDE',
    lazer: 'LAZER',
    pet: 'PET',
    educacao: 'EDUCAÇÃO',
    vestuario: 'VESTUÁRIO',
  },
  paymentMethods: [...ALLOWED_PAYMENT_METHODS],
  paymentTargets: [
    { id: 'target-luz', label: 'luz', type: 'fixedExpense' },
    { id: 'target-internet', label: 'internet', type: 'fixedExpense' },
    { id: 'target-salario', label: 'salario', type: 'revenue' },
  ],
};
