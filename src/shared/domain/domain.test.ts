import { describe, expect, it } from 'vitest';
import { migrateLegacySettings, parseLegacyCardBill } from './migrations';
import { normalizeFixedExpense, normalizeInstallment } from './normalizers';
import { OVERRIDE_TYPES } from './constants';
import { markBillAsPaid } from '../selectors/summarySelectors';
import type { MonthOverride } from './types';

describe('domínio: migrações e normalizadores', () => {
  describe('parseLegacyCardBill', () => {
    it('parses null/undefined/empty', () => {
      expect(parseLegacyCardBill(null)).toBeNull();
      expect(parseLegacyCardBill(undefined)).toBeNull();
      expect(parseLegacyCardBill('')).toBeNull();
    });

    it('parses valid numbers', () => {
      expect(parseLegacyCardBill(500)).toBe(500);
      expect(parseLegacyCardBill(0)).toBeNull();
      expect(parseLegacyCardBill(-100)).toBeNull();
    });

    it('parses BRL formatted strings', () => {
      expect(parseLegacyCardBill('R$ 500,00')).toBe(500);
      expect(parseLegacyCardBill('1.234,56')).toBe(1234.56);
      expect(parseLegacyCardBill('500')).toBe(500);
    });

    it('rejects invalid values', () => {
      expect(parseLegacyCardBill('abc')).toBeNull();
      expect(parseLegacyCardBill(NaN)).toBeNull();
    });
  });

  describe('normalizeFixedExpense', () => {
    it('keeps cartao with any card', () => {
      const result = normalizeFixedExpense({ name: 'TV', paymentMethod: 'cartao', card: 'nubank' });
      expect(result.paymentMethod).toBe('cartao');
      expect((result as any).card).toBe('nubank');
    });

    it('keeps cartao for custom card ids', () => {
      const result = normalizeFixedExpense({
        name: 'Seguro',
        paymentMethod: 'cartao',
        card: 'santander',
      });
      expect(result.paymentMethod).toBe('cartao');
      expect((result as any).card).toBe('santander');
    });

    it('preserves unknown payment methods and defaults only missing ones to boleto', () => {
      expect(normalizeFixedExpense({ name: 'Test', paymentMethod: 'VR' }).paymentMethod).toBe('VR');
      expect(normalizeFixedExpense({ name: 'Test' }).paymentMethod).toBe('boleto');
      expect(normalizeFixedExpense({ name: 'Test', paymentMethod: '' }).paymentMethod).toBe(
        'boleto'
      );
    });

    it('removes card for non-cartao methods', () => {
      const result = normalizeFixedExpense({ name: 'Test', paymentMethod: 'pix', card: 'nubank' });
      expect((result as any).card).toBeNull();
    });

    it('defaults missing card to outro', () => {
      const result = normalizeFixedExpense({ name: 'Test', paymentMethod: 'cartao' });
      expect((result as any).card).toBe('outro');
    });

    it('preserves custom card ids with cartao', () => {
      const result = normalizeFixedExpense({ name: 'Test', paymentMethod: 'cartao', card: 'itau' });
      expect(result.paymentMethod).toBe('cartao');
      expect((result as any).card).toBe('itau');
    });

    it('handles cartao with outro card', () => {
      const result = normalizeFixedExpense({
        name: 'Test',
        paymentMethod: 'cartao',
        card: 'outro',
      });
      expect(result.paymentMethod).toBe('cartao');
      expect((result as any).card).toBe('outro');
    });
  });

  describe('normalizeInstallment', () => {
    it('normalizes valid cards', () => {
      expect(normalizeInstallment({ card: 'santander' }).card).toBe('santander');
      expect(normalizeInstallment({ card: 'nubank' }).card).toBe('nubank');
      expect(normalizeInstallment({ card: 'outro' }).card).toBe('outro');
    });

    it('preserves custom card ids (user-added cards)', () => {
      expect(normalizeInstallment({ card: 'itau' }).card).toBe('itau');
      expect(normalizeInstallment({ card: 'meu-banco' }).card).toBe('meu-banco');
    });

    it('defaults empty or missing card to outro', () => {
      expect(normalizeInstallment({ card: '' }).card).toBe('outro');
      expect(normalizeInstallment({}).card).toBe('outro');
      expect(normalizeInstallment({ card: '   ' }).card).toBe('outro');
    });
  });

  describe('migrateLegacySettings', () => {
    const override = (monthKey: string): MonthOverride => ({
      id: 'o1',
      type: OVERRIDE_TYPES.CARD_BILL_AMOUNT,
      itemId: 'nubank',
      monthKey,
      amount: 100,
    });

    it('sem faturas legadas, não cria overrides', () => {
      expect(migrateLegacySettings({}, [], '2026-04').monthOverrides).toHaveLength(0);
    });

    it('não migra se o mês já tem fatura manual', () => {
      const result = migrateLegacySettings(
        { cardBills: { nubank: '200' } },
        [override('2026-04')],
        '2026-04'
      );
      expect(result.monthOverrides).toHaveLength(1);
    });

    it('migra faturas legadas válidas para o mês informado', () => {
      const result = migrateLegacySettings(
        { cardBills: { nubank: '500', santander: '300' }, other: 'value' },
        [],
        '2026-04'
      );
      expect(result.monthOverrides).toHaveLength(2);
      const nubank = result.monthOverrides.find((o) => o.itemId === 'nubank');
      const santander = result.monthOverrides.find((o) => o.itemId === 'santander');
      expect(nubank).toMatchObject({ amount: 500, monthKey: '2026-04' });
      expect(santander?.amount).toBe(300);
    });

    it('ignora valores inválidos', () => {
      const result = migrateLegacySettings(
        { cardBills: { nubank: 'invalid', santander: '200' } },
        [],
        '2026-04'
      );
      expect(result.monthOverrides).toHaveLength(1);
      expect(result.monthOverrides[0]?.itemId).toBe('santander');
    });

    it('cartões em lista viram entidades e o tema premium vira dark', () => {
      const result = migrateLegacySettings(
        {
          theme: 'premium',
          cardBills: [
            { id: 'c1', name: 'Inter' },
            { id: 'c2', name: 'Nu' },
          ],
        },
        [],
        '2026-04'
      );
      expect(result.theme).toBe('dark');
      expect(result.cards).toEqual([
        { id: 'c1', name: 'Inter', order: 0 },
        { id: 'c2', name: 'Nu', order: 1 },
      ]);
      expect(migrateLegacySettings({ theme: 'default' }, [], '2026-04').theme).toBe('light');
    });
  });

  describe('markBillAsPaid', () => {
    it('should mark fixed expenses and installments as paid for a given card', () => {
      const cardKey = 'card1';
      const cardBills = { card1: 1000 };
      const fixedExpenses = [
        { id: 'f1', name: 'Internet', amount: 120, paid: false, card: 'card1' },
      ];
      const installments = [{ id: 'i1', card: 'card1', installmentValue: 500, paid: false }];
      const billPaymentMap = { card1: false };

      markBillAsPaid(
        cardKey,
        cardBills,
        fixedExpenses as any as import('./types').MonthViewFixedExpense[],
        installments as any as import('./types').MonthViewInstallment[],
        billPaymentMap
      );

      expect(fixedExpenses[0].paid).toBe(true);
      expect(installments[0].paid).toBe(true);
      expect(billPaymentMap[cardKey]).toBe(true);
    });

    it('should not mark already paid items again', () => {
      const cardKey = 'card1';
      const cardBills = { card1: 1000 };
      const fixedExpenses = [
        { id: 'f1', name: 'Internet', amount: 120, paid: true, card: 'card1' },
      ];
      const installments = [{ id: 'i1', card: 'card1', installmentValue: 500, paid: true }];
      const billPaymentMap = { card1: false };

      markBillAsPaid(
        cardKey,
        cardBills,
        fixedExpenses as any as import('./types').MonthViewFixedExpense[],
        installments as any as import('./types').MonthViewInstallment[],
        billPaymentMap
      );

      expect(fixedExpenses[0].paid).toBe(true);
      expect(installments[0].paid).toBe(true);
      expect(billPaymentMap[cardKey]).toBe(true);
    });
  });
});
