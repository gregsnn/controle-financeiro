import Dexie, { type Table } from 'dexie';
import type {
  FinanceState,
  FixedExpense,
  Installment,
  Meta,
  MonthOverride,
  Revenue,
  Settings,
  VariableExpense,
} from '../../domain/types';
import type { IFinanceRepository } from './financeRepository';
import { emptyFinanceState, financeSchemaVersion } from './schema';
import { parseMonthKey } from '../dates';
import { clone, monthKey } from '../utils';

interface KeyValueRow {
  key: string;
  value: unknown;
}

class FinanceDatabase extends Dexie {
  fixedExpenses!: Table<FixedExpense, string>;
  variableExpenses!: Table<VariableExpense, string>;
  installments!: Table<Installment, string>;
  revenues!: Table<Revenue, string>;
  monthOverrides!: Table<MonthOverride, string>;
  settings!: Table<KeyValueRow, string>;
  meta!: Table<KeyValueRow, string>;

  constructor() {
    super('controle-financeiro-v2-db');
    this.version(1).stores({
      fixedExpenses: 'id,active,startMonth,endMonth',
      variableExpenses: 'id,monthKey,date,paymentMethod,card,paid',
      installments: 'id,active,startMonth,closedAt',
      revenues: 'id,active,startMonth,endMonth',
      monthOverrides: 'id,type,itemId,monthKey',
      settings: 'key',
      meta: 'key',
    });

    // Version 2: Removed - legacy importedTransactions table cleanup
    // No longer needed as importedTransactions table was deprecated

    this.version(3).stores({
      fixedExpenses: 'id,active,startMonth,endMonth',
      variableExpenses: 'id,monthKey,date,paymentMethod,card,paid',
      installments: 'id,active,startMonth,closedAt',
      revenues: 'id,active,startMonth,endMonth',
      monthOverrides: 'id,type,itemId,monthKey',
      settings: 'key',
      meta: 'key',
    });

    this.version(5).stores({
      fixedExpenses: 'id,active,startMonth,endMonth',
      variableExpenses: 'id,monthKey,date,paymentMethod,card,paid',
      installments: 'id,active,startMonth,closedAt',
      revenues: 'id,active,startMonth,endMonth',
      monthOverrides: 'id,type,itemId,monthKey',
      settings: 'key',
      meta: 'key',
    });
  }
}

class DexieFinanceRepository implements IFinanceRepository {
  private db: FinanceDatabase;

  constructor() {
    this.db = new FinanceDatabase();
  }

  async loadState(): Promise<FinanceState> {
    const [
      fixedExpenses,
      variableExpenses,
      installments,
      revenues,
      monthOverrides,
      settingsRows,
      metaRows,
    ] = await Promise.all([
      this.db.fixedExpenses.toArray(),
      this.db.variableExpenses.toArray(),
      this.db.installments.toArray(),
      this.db.revenues.toArray(),
      this.db.monthOverrides.toArray(),
      this.db.settings.toArray(),
      this.db.meta.toArray(),
    ]);

    const settings = settingsRows.reduce(
      (acc, row) => ({ ...acc, [row.key]: row.value }),
      {} as Record<string, unknown>
    );
    const meta = metaRows.reduce(
      (acc, row) => ({ ...acc, [row.key]: row.value }),
      {} as Record<string, unknown>
    );
    const currentMonthKey = (settings.currentMonthKey as string | null) || null;

    const currentDate = currentMonthKey ? parseMonthKey(currentMonthKey) : new Date();

    const defaultState = emptyFinanceState();

    return {
      ...clone(defaultState),
      currentDate,
      fixedExpenses,
      variableExpenses,
      installments,
      revenues,
      monthOverrides,
      settings: { ...defaultState.settings, ...settings, currentMonthKey } as Settings,
      meta: {
        ...defaultState.meta,
        schemaVersion: financeSchemaVersion,
        ...meta,
      } as Meta,
    };
  }

  private get tables() {
    return [
      this.db.fixedExpenses,
      this.db.variableExpenses,
      this.db.installments,
      this.db.revenues,
      this.db.monthOverrides,
      this.db.settings,
      this.db.meta,
    ];
  }

  async saveState(state: FinanceState | null): Promise<void> {
    const payload = state || emptyFinanceState();
    const { settingsRows, metaRows } = toKeyValueRows(payload);
    // Perform incremental writes: update/insert new items and remove deleted ones
    await this.db.transaction('rw', this.tables, async () => {
      await syncTable(this.db.fixedExpenses, payload.fixedExpenses);
      await syncTable(this.db.variableExpenses, payload.variableExpenses);
      await syncTable(this.db.installments, payload.installments);
      await syncTable(this.db.revenues, payload.revenues);
      await syncTable(this.db.monthOverrides, payload.monthOverrides);
      await syncKeyValueTable(this.db.settings, settingsRows);
      await syncKeyValueTable(this.db.meta, metaRows);
    });
  }

  async replaceAll(state: FinanceState): Promise<void> {
    const { settingsRows, metaRows } = toKeyValueRows(state);
    await this.db.transaction('rw', this.tables, async () => {
      await Promise.all(this.tables.map((table) => table.clear()));
      await this.db.fixedExpenses.bulkPut(state.fixedExpenses || []);
      await this.db.variableExpenses.bulkPut(state.variableExpenses || []);
      await this.db.installments.bulkPut(state.installments || []);
      await this.db.revenues.bulkPut(state.revenues || []);
      await this.db.monthOverrides.bulkPut(state.monthOverrides || []);
      await this.db.settings.bulkPut(settingsRows);
      await this.db.meta.bulkPut(metaRows);
    });
  }

  async clearAll(): Promise<void> {
    await this.db.transaction('rw', this.tables, async () => {
      await Promise.all(this.tables.map((table) => table.clear()));
    });
  }

  async reset(): Promise<void> {
    await this.clearAll();
  }
}

function toKeyValueRows(state: FinanceState): {
  settingsRows: KeyValueRow[];
  metaRows: KeyValueRow[];
} {
  const settingsRows: KeyValueRow[] = Object.entries(state.settings || {})
    .filter(([key]) => key !== 'currentMonthKey')
    .map(([key, value]) => ({ key, value }));
  settingsRows.push({ key: 'currentMonthKey', value: monthKey(state.currentDate || new Date()) });

  const metaRows: KeyValueRow[] = Object.entries({
    ...state.meta,
    schemaVersion: financeSchemaVersion,
  }).map(([key, value]) => ({ key, value }));

  return { settingsRows, metaRows };
}

async function syncTable<T extends { id: string }>(
  table: Table<T, string>,
  items: T[] | undefined
) {
  const desired = items || [];
  const desiredIds = new Set(desired.map((item) => item.id));
  const existingIds = (await table.toCollection().primaryKeys()) as string[];

  if (desired.length > 0) await table.bulkPut(desired);

  const toDelete = existingIds.filter((id) => !desiredIds.has(id));
  if (toDelete.length) await table.bulkDelete(toDelete);
}

async function syncKeyValueTable(table: Table<KeyValueRow, string>, rows: KeyValueRow[]) {
  if (rows.length) await table.bulkPut(rows);
  const desiredKeys = new Set(rows.map((row) => row.key));
  const existingKeys = (await table.toCollection().primaryKeys()) as string[];
  const toDelete = existingKeys.filter((key) => !desiredKeys.has(key));
  if (toDelete.length) await table.bulkDelete(toDelete);
}

export const financeRepository: IFinanceRepository = new DexieFinanceRepository();

// Backward-compatible exports
export async function loadFinanceState() {
  return financeRepository.loadState();
}

export async function saveFinanceState(state: FinanceState | null) {
  return financeRepository.saveState(state);
}

export async function resetFinanceDatabase() {
  return financeRepository.reset();
}
