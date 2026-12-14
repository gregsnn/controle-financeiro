import { describe, expect, it } from 'vitest';
import { createDefaultVariableExpense } from './factories';
import { normalizeVariableExpense } from './normalizers';
import { patchItem, removeById, upsertById } from './reducers';

describe('variable expense domain', () => {
  it('creates a default variable expense with low-friction defaults', () => {
    const item = createDefaultVariableExpense({ name: 'Mercado', amount: 120 });

    expect(item.id).toMatch(/^var_/);
    expect(item.name).toBe('Mercado');
    expect(item.amount).toBe(120);
    expect(item.category).toBe('outro');
    expect(item.paymentMethod).toBe('pix');
    expect(item.card).toBeNull();
    expect(item.paid).toBe(true);
  });

  it('normalizes card variable expenses as pending by default', () => {
    const item = normalizeVariableExpense({
      name: 'Farmacia',
      amount: 80,
      date: '2026-05-10',
      paymentMethod: 'cartao',
      card: '',
    });

    expect(item.monthKey).toBe('2026-05');
    expect(item.paymentMethod).toBe('cartao');
    expect(item.card).toBe('outro');
    expect(item.paid).toBe(false);
  });

  it('preserves unknown payment methods without card', () => {
    const item = normalizeVariableExpense({
      name: 'Cafe',
      amount: 12,
      date: '2026-05-11',
      paymentMethod: 'cheque',
      card: 'itau',
    });

    expect(item.paymentMethod).toBe('cheque');
    expect(item.card).toBeNull();
  });

  it('defaults missing payment method to pix', () => {
    expect(normalizeVariableExpense({ name: 'Cafe', amount: 12 }).paymentMethod).toBe('pix');
  });

  it('adds, updates and removes variable expenses through list reducers', () => {
    const created = createDefaultVariableExpense({
      id: 'var-1',
      name: 'Mercado',
      amount: 120,
      date: '2026-05-10',
      monthKey: '2026-05',
    });
    const withExpense = upsertById([], created);

    expect(withExpense).toHaveLength(1);
    expect(withExpense[0]).toMatchObject({ id: 'var-1', name: 'Mercado', amount: 120 });

    const updated = upsertById(withExpense, patchItem(created, { amount: 150, paid: false }));
    expect(updated).toHaveLength(1);
    expect(updated[0]).toMatchObject({ amount: 150, paid: false });

    expect(removeById(updated, ['var-1'])).toHaveLength(0);
  });
});
