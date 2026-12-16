import { describe, expect, it } from 'vitest';
import { normalizeFixedExpense, normalizeInstallment } from './normalizers';

describe('domínio: normalizadores', () => {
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
});
