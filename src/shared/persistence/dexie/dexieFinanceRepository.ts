import { liveQuery, type Table } from 'dexie';
import type { Meta, Settings, SyncMeta } from '../../domain/types';
import type {
  EntityRepositories,
  EntityRepository,
  FinanceRepository,
  FinanceSnapshot,
  ListOptions,
} from '../financeRepository';
import { FinanceDatabase, type KeyValueRow } from './db';

function filterList<T extends SyncMeta>(items: T[], opts: ListOptions = {}): T[] {
  return items.filter((item) => {
    if (!opts.includeDeleted && item.deletedAt) return false;
    if (opts.since && !(item.updatedAt > opts.since)) return false;
    return true;
  });
}

function createEntityRepository<T extends SyncMeta>(table: Table<T, string>): EntityRepository<T> {
  return {
    async list(opts) {
      return filterList(await table.toArray(), opts);
    },
    async put(item) {
      await table.put(item);
    },
    async putMany(items) {
      if (items.length > 0) await table.bulkPut(items);
    },
    async delete(id, at = new Date().toISOString()) {
      const existing = await table.get(id);
      if (!existing) return;
      await table.put({ ...existing, deletedAt: at, updatedAt: at });
    },
    observe(cb) {
      const subscription = liveQuery(() => table.toArray()).subscribe({
        next: (items) => cb(filterList(items)),
        error: (error: unknown) => console.error('observe falhou:', error),
      });
      return () => subscription.unsubscribe();
    },
  };
}

function rowsToObject(rows: KeyValueRow[]): Record<string, unknown> {
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

function objectToRows(value: object): KeyValueRow[] {
  return Object.entries(value).map(([key, entry]) => ({ key, value: entry }));
}

/** Implementação local do `FinanceRepository` sobre IndexedDB (Dexie). */
export class DexieFinanceRepository implements FinanceRepository {
  readonly db: FinanceDatabase;
  readonly fixedExpenses: EntityRepositories['fixedExpenses'];
  readonly variableExpenses: EntityRepositories['variableExpenses'];
  readonly installments: EntityRepositories['installments'];
  readonly revenues: EntityRepositories['revenues'];
  readonly monthOverrides: EntityRepositories['monthOverrides'];
  readonly cards: EntityRepositories['cards'];
  readonly settings: FinanceRepository['settings'];
  readonly meta: FinanceRepository['meta'];

  constructor(db: FinanceDatabase = new FinanceDatabase()) {
    this.db = db;
    this.fixedExpenses = createEntityRepository(db.fixedExpenses);
    this.variableExpenses = createEntityRepository(db.variableExpenses);
    this.installments = createEntityRepository(db.installments);
    this.revenues = createEntityRepository(db.revenues);
    this.monthOverrides = createEntityRepository(db.monthOverrides);
    this.cards = createEntityRepository(db.cards);
    this.settings = {
      get: async () => {
        const rows = await db.settings.toArray();
        return rows.length > 0 ? (rowsToObject(rows) as unknown as Settings) : null;
      },
      put: async (settings) => {
        await db.settings.bulkPut(objectToRows(settings));
      },
    };
    this.meta = {
      get: async () => {
        const rows = await db.meta.toArray();
        return rows.length > 0 ? (rowsToObject(rows) as unknown as Meta) : null;
      },
      put: async (meta) => {
        await db.meta.bulkPut(objectToRows(meta));
      },
    };
  }

  private get allTables() {
    const { db } = this;
    return [
      db.fixedExpenses,
      db.variableExpenses,
      db.installments,
      db.revenues,
      db.monthOverrides,
      db.cards,
      db.settings,
      db.meta,
    ];
  }

  async replaceAll(snapshot: FinanceSnapshot): Promise<void> {
    const { db } = this;
    await db.transaction('rw', this.allTables, async () => {
      for (const table of this.allTables) await table.clear();
      await db.fixedExpenses.bulkPut(snapshot.fixedExpenses);
      await db.variableExpenses.bulkPut(snapshot.variableExpenses);
      await db.installments.bulkPut(snapshot.installments);
      await db.revenues.bulkPut(snapshot.revenues);
      await db.monthOverrides.bulkPut(snapshot.monthOverrides);
      await db.cards.bulkPut(snapshot.cards);
      await db.settings.bulkPut(objectToRows(snapshot.settings));
      await db.meta.bulkPut(objectToRows(snapshot.meta));
    });
  }

  async clearAll(): Promise<void> {
    await this.db.transaction('rw', this.allTables, async () => {
      for (const table of this.allTables) await table.clear();
    });
  }
}
