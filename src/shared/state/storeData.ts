import {
  createDefaultFixedExpense,
  createDefaultInstallment,
  createDefaultRevenue,
  createDefaultVariableExpense,
} from '../domain/factories';
import {
  normalizeFixedExpense,
  normalizeInstallment,
  normalizeRevenue,
  normalizeVariableExpense,
  readSettingsExtras,
} from '../domain/normalizers';
import { sortCards } from '../domain/reducers';
import type { EntityName, FinanceData, FinanceEntities, Meta, Synced } from '../domain/types';
import type { FinanceRepository, FinanceSnapshot } from '../persistence/financeRepository';
import { toIsoInstant } from '../persistence/backup/exportData';
import { emptyFinanceData } from '../persistence/schema';

/** Entidades com CRUD direto pela UI. */
export type CrudEntity = 'fixedExpenses' | 'variableExpenses' | 'installments' | 'revenues';

export type EntityLists = { [K in EntityName]: FinanceEntities[K][] };

export const FACTORIES: {
  [K in CrudEntity]: (data: Partial<FinanceEntities[K]>) => FinanceEntities[K];
} = {
  fixedExpenses: createDefaultFixedExpense,
  variableExpenses: createDefaultVariableExpense,
  installments: createDefaultInstallment,
  revenues: createDefaultRevenue,
};

const toRecord = (item: object): Record<string, unknown> => ({ ...item });

export function stamp<T extends { id: string; deletedAt?: string | null }>(
  item: T,
  at: string,
  deleted = false
): Synced<T> {
  return { ...item, updatedAt: at, deletedAt: deleted ? at : (item.deletedAt ?? null) };
}

export function toSnapshot(data: FinanceData, at: string): FinanceSnapshot {
  const lists: EntityLists = data;
  const stampAll = <K extends EntityName>(name: K): Synced<FinanceEntities[K]>[] =>
    lists[name].map((item) => stamp(item, item.updatedAt ?? at));
  return {
    fixedExpenses: stampAll('fixedExpenses'),
    variableExpenses: stampAll('variableExpenses'),
    installments: stampAll('installments'),
    revenues: stampAll('revenues'),
    monthOverrides: stampAll('monthOverrides'),
    cards: stampAll('cards'),
    settings: data.settings,
    meta: data.meta,
  };
}

/** Lê tudo do repositório e normaliza; `storedMeta` diz se a meta já existia. */
export async function loadFinanceData(
  repo: FinanceRepository
): Promise<{ data: FinanceData; storedMeta: Meta | null }> {
  const [
    fixedExpenses,
    variableExpenses,
    installments,
    revenues,
    monthOverrides,
    cards,
    settings,
    meta,
  ] = await Promise.all([
    repo.fixedExpenses.list(),
    repo.variableExpenses.list(),
    repo.installments.list(),
    repo.revenues.list(),
    repo.monthOverrides.list(),
    repo.cards.list(),
    repo.settings.get(),
    repo.meta.get(),
  ]);
  const empty = emptyFinanceData();
  const data: FinanceData = {
    fixedExpenses: fixedExpenses.map((item) => normalizeFixedExpense(toRecord(item))),
    variableExpenses: variableExpenses.map((item) => normalizeVariableExpense(toRecord(item))),
    installments: installments.map((item) => normalizeInstallment(toRecord(item))),
    revenues: revenues.map((item) => normalizeRevenue(toRecord(item))),
    monthOverrides,
    cards: sortCards(cards),
    settings: {
      theme: settings?.theme === 'dark' ? 'dark' : empty.settings.theme,
      ...readSettingsExtras(settings),
    },
    meta: meta
      ? {
          schemaVersion: meta.schemaVersion ?? empty.meta.schemaVersion,
          createdAt: toIsoInstant(meta.createdAt) ?? empty.meta.createdAt,
          lastResetAt: toIsoInstant(meta.lastResetAt),
        }
      : empty.meta,
  };
  return { data, storedMeta: meta ?? null };
}
