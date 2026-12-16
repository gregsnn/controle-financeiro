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
import type {
  EntityName,
  FinanceData,
  FinanceEntities,
  Meta,
  Settings,
  Synced,
} from '../domain/types';
import type {
  FinanceRepository,
  FinanceSnapshot,
  RawFinanceData,
} from '../persistence/financeRepository';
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

const NORMALIZERS: { [K in EntityName]: (item: Synced<FinanceEntities[K]>) => FinanceEntities[K] } =
  {
    fixedExpenses: (item) => normalizeFixedExpense(toRecord(item)),
    variableExpenses: (item) => normalizeVariableExpense(toRecord(item)),
    installments: (item) => normalizeInstallment(toRecord(item)),
    revenues: (item) => normalizeRevenue(toRecord(item)),
    monthOverrides: (item) => item,
    cards: (item) => item,
  };

export function normalizeEntity<K extends EntityName>(
  entity: K,
  item: Synced<FinanceEntities[K]>
): FinanceEntities[K] {
  return NORMALIZERS[entity](item);
}

export function normalizeSettings(settings: Settings | null): Settings {
  return {
    theme: settings?.theme === 'dark' ? 'dark' : emptyFinanceData().settings.theme,
    ...readSettingsExtras(settings),
  };
}

export function normalizeFinanceData({ lists, settings, meta }: RawFinanceData): FinanceData {
  return {
    fixedExpenses: lists.fixedExpenses.map((item) => normalizeEntity('fixedExpenses', item)),
    variableExpenses: lists.variableExpenses.map((item) =>
      normalizeEntity('variableExpenses', item)
    ),
    installments: lists.installments.map((item) => normalizeEntity('installments', item)),
    revenues: lists.revenues.map((item) => normalizeEntity('revenues', item)),
    monthOverrides: lists.monthOverrides,
    cards: sortCards(lists.cards),
    settings: normalizeSettings(settings),
    meta: normalizeMeta(meta),
  };
}

export function normalizeMeta(meta: Meta | null): Meta {
  const empty = emptyFinanceData().meta;
  if (!meta) return empty;
  return {
    schemaVersion: meta.schemaVersion ?? empty.schemaVersion,
    createdAt: toIsoInstant(meta.createdAt) ?? empty.createdAt,
    lastResetAt: toIsoInstant(meta.lastResetAt),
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
  const lists = { fixedExpenses, variableExpenses, installments, revenues, monthOverrides, cards };
  return {
    data: normalizeFinanceData({ lists, settings: settings ?? null, meta: meta ?? null }),
    storedMeta: meta ?? null,
  };
}
