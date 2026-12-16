import { describe, expect, it } from 'vitest';
import type { MonthOverride, Synced, VariableExpense } from '../../domain/types';
import { MAPPERS, settingsFromApi, settingsToApi } from './mapping';

const sync = { updatedAt: '2026-12-16T02:00:00.000Z', deletedAt: null };

describe('mapeamento app ↔ API', () => {
  it('reais viram centavos inteiros e voltam iguais', () => {
    const item: Synced<VariableExpense> = {
      id: 'v1',
      name: 'Mercado',
      amount: 45.9,
      date: '2026-12-02',
      monthKey: '2026-12',
      category: 'mercado',
      paymentMethod: 'cartao',
      card: 'nu',
      paid: false,
      notes: '',
      ...sync,
    };
    const api = MAPPERS.variableExpenses.toApi(item);
    expect(api).toMatchObject({ amountCents: 4590, cardId: 'nu' });
    expect('amount' in api).toBe(false);
    expect(MAPPERS.variableExpenses.fromApi({ ...api, ...sync })).toEqual(item);
  });

  it('campos opcionais: ausente ↔ null, sem campos extras', () => {
    const override: Synced<MonthOverride> = {
      id: 'o1',
      type: 'fixedExpensePayment',
      itemId: 'f1',
      monthKey: '2026-12',
      paid: true,
      ...sync,
    };
    const api = MAPPERS.monthOverrides.toApi({ ...override, extra: 'x' } as typeof override);
    expect(api).toEqual({
      id: 'o1',
      type: 'fixedExpensePayment',
      itemId: 'f1',
      monthKey: '2026-12',
      amountCents: null,
      name: null,
      hidden: null,
      paid: true,
      deletedAt: null,
    });
    expect(MAPPERS.monthOverrides.fromApi({ ...api, ...sync })).toEqual(override);
  });

  it('settings: lastBackupAt opcional', () => {
    expect(settingsToApi({ theme: 'dark' })).toEqual({ theme: 'dark', lastBackupAt: null });
    expect(settingsFromApi({ theme: 'dark', lastBackupAt: null })).toEqual({ theme: 'dark' });
  });
});
