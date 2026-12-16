import { describe, expect, it } from 'vitest';
import { emptyFinanceData, financeSchemaVersion } from './schema';

describe('schema', () => {
  it('versão do schema acompanha o banco (v7)', () => {
    expect(financeSchemaVersion).toBe(7);
  });

  it('estado vazio tem todas as coleções, tema claro e meta', () => {
    const empty = emptyFinanceData();
    for (const key of [
      'fixedExpenses',
      'variableExpenses',
      'installments',
      'revenues',
      'monthOverrides',
      'cards',
    ] as const) {
      expect(empty[key]).toEqual([]);
    }
    expect(empty.settings).toEqual({ theme: 'light' });
    expect(empty.meta.schemaVersion).toBe(financeSchemaVersion);
    expect(Number.isNaN(Date.parse(empty.meta.createdAt))).toBe(false);
    expect(empty.meta.lastResetAt).toBeNull();
  });

  it('cada chamada devolve um objeto novo', () => {
    expect(emptyFinanceData().fixedExpenses).not.toBe(emptyFinanceData().fixedExpenses);
  });
});
