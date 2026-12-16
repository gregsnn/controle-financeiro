import type { FinanceData } from '../domain/types';

/** Versão do formato dos dados (igual à versão do banco Dexie). */
export const financeSchemaVersion = 7;

/** Única definição do estado vazio. */
export function emptyFinanceData(): FinanceData {
  return {
    fixedExpenses: [],
    variableExpenses: [],
    installments: [],
    revenues: [],
    monthOverrides: [],
    cards: [],
    settings: { theme: 'light' },
    meta: {
      schemaVersion: financeSchemaVersion,
      createdAt: new Date().toISOString(),
      lastResetAt: null,
    },
  };
}
