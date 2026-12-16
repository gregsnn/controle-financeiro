import { describe, expect, it } from 'vitest';
import { cleanLegacyRefs, type LegacyLists } from './legacyCleanup';
import type { FixedExpense, Installment, MonthOverride, VariableExpense } from './types';

const fixed = (over: Partial<FixedExpense>): FixedExpense => ({
  id: 'f1',
  name: 'Internet',
  amount: 100,
  dueDay: 10,
  category: 'casa',
  paymentMethod: 'pix',
  card: null,
  active: true,
  startMonth: '2026-01',
  endMonth: null,
  notes: '',
  ...over,
});

const variable = (over: Partial<VariableExpense>): VariableExpense => ({
  id: 'v1',
  name: 'Mercado',
  amount: 50,
  date: '2026-12-01',
  monthKey: '2026-12',
  category: 'mercado',
  paymentMethod: 'pix',
  card: null,
  paid: true,
  notes: '',
  ...over,
});

const installment = (card: string): Installment => ({
  id: 'i1',
  name: 'TV',
  totalInstallments: 10,
  currentInstallment: 1,
  installmentValue: 120,
  card,
  category: 'casa',
  startMonth: '2026-12',
  active: true,
  closedAt: null,
});

const override = (type: MonthOverride['type'], itemId: string): MonthOverride => ({
  id: 'o1',
  type,
  itemId,
  monthKey: '2026-12',
  amount: 300,
});

const base = (over: Partial<LegacyLists>): LegacyLists => ({
  cards: [{ id: 'card_nu', name: 'Nubank' }],
  fixedExpenses: [],
  variableExpenses: [],
  installments: [],
  monthOverrides: [],
  ...over,
});

describe('cleanLegacyRefs', () => {
  it('troca forma de pagamento com o cartão por cartao + id', () => {
    const data = cleanLegacyRefs(
      base({
        fixedExpenses: [fixed({ paymentMethod: 'card_nu' })],
        variableExpenses: [variable({ paymentMethod: 'nubank' })],
      })
    );
    expect(data.fixedExpenses[0]).toMatchObject({ paymentMethod: 'cartao', card: 'card_nu' });
    expect(data.variableExpenses[0]).toMatchObject({ paymentMethod: 'cartao', card: 'card_nu' });
  });

  it('troca o nome do cartão pelo id em gastos, parcelas e faturas', () => {
    const data = cleanLegacyRefs(
      base({
        variableExpenses: [variable({ paymentMethod: 'cartao', card: 'NUBANK' })],
        installments: [installment('Nubank')],
        monthOverrides: [override('cardBillAmount', 'nubank'), override('revenue', 'nubank')],
      })
    );
    expect(data.variableExpenses[0].card).toBe('card_nu');
    expect(data.installments[0].card).toBe('card_nu');
    expect(data.monthOverrides[0].itemId).toBe('card_nu');
    expect(data.monthOverrides[1].itemId).toBe('nubank');
  });

  it('mantém o que já está certo, formas de pagamento próprias e o cartão "outro"', () => {
    const input = base({
      fixedExpenses: [
        fixed({ paymentMethod: 'VR' }),
        fixed({ paymentMethod: 'cartao', card: 'outro' }),
      ],
      installments: [installment('card_nu'), installment('outro')],
    });
    const data = cleanLegacyRefs(input);
    expect(data.fixedExpenses[0]).toBe(input.fixedExpenses[0]);
    expect(data.fixedExpenses[1]).toBe(input.fixedExpenses[1]);
    expect(data.installments).toEqual(input.installments);
  });
});
