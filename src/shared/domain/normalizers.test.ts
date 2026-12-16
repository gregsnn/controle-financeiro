import { describe, expect, it } from 'vitest';
import { validateBackup } from '../persistence/backup/backupValidation';
import { buildExportData } from '../persistence/backup/exportData';
import { emptyFinanceData } from '../persistence/schema';
import {
  normalizeFixedExpense,
  normalizeInstallment,
  normalizeRevenue,
  normalizeVariableExpense,
} from './normalizers';
import type { FinanceData } from './types';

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
    const state: FinanceData = {
      ...emptyFinanceData(),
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
    expect(result.data.fixedExpenses[0]).toMatchObject({ category: 'Pet', paymentMethod: 'VR' });
    expect(result.data.variableExpenses[0]).toMatchObject({
      category: 'Pet',
      paymentMethod: 'VR',
    });
  });

  it('preserva updatedAt e deletedAt (campos de sync) em todas as entidades', () => {
    const sync = { updatedAt: '2026-12-14T10:00:00.000Z', deletedAt: '2026-12-14T11:00:00.000Z' };
    expect(normalizeVariableExpense({ id: 'v', amount: 1, ...sync })).toMatchObject(sync);
    expect(normalizeFixedExpense({ id: 'f', ...sync })).toMatchObject(sync);
    expect(normalizeInstallment({ id: 'i', ...sync })).toMatchObject(sync);
    expect(normalizeRevenue({ id: 'r', ...sync })).toMatchObject(sync);
    expect(normalizeVariableExpense({ id: 'v', deletedAt: null })).toHaveProperty(
      'deletedAt',
      null
    );
  });

  it('tipos errados viram defaults em vez de vazar para o domínio', () => {
    const fixed = normalizeFixedExpense({ id: 'f', amount: '12.5', dueDay: 'x', active: 0 });
    expect(fixed).toMatchObject({ amount: 0, dueDay: null, active: true, notes: '' });
    expect(normalizeRevenue({ id: 'r', baseAmount: '300' }).baseAmount).toBe(0);
  });
});
