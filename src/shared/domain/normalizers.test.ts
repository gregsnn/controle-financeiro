import { describe, expect, it } from 'vitest';
import { validateBackup } from '../lib/persistence/backupValidation';
import { buildExportData } from '../lib/persistence/exportData';
import { emptyFinanceState } from '../lib/persistence/schema';
import { normalizeFixedExpense, normalizeVariableExpense } from './normalizers';
import type { FinanceState } from './types';

describe('normalizers preservam valores desconhecidos', () => {
  it('mantém categoria "Pet" e meio "VR" num gasto variável', () => {
    const item = normalizeVariableExpense({
      id: 'v1',
      name: 'Ração',
      amount: 90,
      date: '2026-12-14',
      category: 'Pet',
      paymentMethod: 'VR',
    });
    expect(item.category).toBe('Pet');
    expect(item.paymentMethod).toBe('VR');
    expect(item.card).toBeNull();
  });

  it('usa default só quando o campo está ausente ou vazio', () => {
    const item = normalizeVariableExpense({ id: 'v2', amount: 1, category: '', paymentMethod: '' });
    expect(item.category).toBe('outro');
    expect(item.paymentMethod).toBe('pix');
    expect(normalizeFixedExpense({ id: 'f', paymentMethod: undefined }).paymentMethod).toBe(
      'boleto'
    );
  });

  it('round-trip export → import preserva "Pet" e "VR"', () => {
    const state: FinanceState = {
      ...emptyFinanceState(),
      fixedExpenses: [
        {
          id: 'f1',
          name: 'Plano do pet',
          amount: 60,
          dueDay: 5,
          category: 'Pet',
          paymentMethod: 'VR',
          card: null,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      variableExpenses: [
        {
          id: 'v1',
          name: 'Ração',
          amount: 90,
          date: '2026-12-14',
          monthKey: '2026-12',
          category: 'Pet',
          paymentMethod: 'VR',
          card: null,
          paid: true,
          notes: '',
        },
      ],
    };

    const json = JSON.parse(JSON.stringify(buildExportData(state))) as unknown;
    const result = validateBackup(json);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.fixedExpenses[0]).toMatchObject({ category: 'Pet', paymentMethod: 'VR' });
    expect(result.state.variableExpenses[0]).toMatchObject({
      category: 'Pet',
      paymentMethod: 'VR',
    });
  });
});
