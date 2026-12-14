import {
  ENTITY_NAMES,
  type EntityName,
  type FinanceEntities,
  type Meta,
  type Settings,
  type Synced,
  type SyncMeta,
} from '../../domain/types';
import type {
  EntityRepository,
  FinanceRepository,
  FinanceSnapshot,
  SyncedLists,
} from '../financeRepository';

const copy = <T>(value: T): T => structuredClone(value);

class InMemoryEntityRepository<T extends SyncMeta> implements EntityRepository<T> {
  readonly rows = new Map<string, T>();
  private listeners = new Set<(items: T[]) => void>();

  private live(): T[] {
    return [...this.rows.values()].filter((item) => !item.deletedAt).map(copy);
  }

  private notify() {
    const items = this.live();
    this.listeners.forEach((listener) => listener(items));
  }

  async list(opts: { includeDeleted?: boolean; since?: string } = {}): Promise<T[]> {
    return [...this.rows.values()]
      .filter((item) => opts.includeDeleted || !item.deletedAt)
      .filter((item) => !opts.since || item.updatedAt > opts.since)
      .map(copy);
  }

  async put(item: T): Promise<void> {
    this.rows.set(item.id, copy(item));
    this.notify();
  }

  async putMany(items: T[]): Promise<void> {
    items.forEach((item) => this.rows.set(item.id, copy(item)));
    if (items.length > 0) this.notify();
  }

  async delete(id: string, at: string = new Date().toISOString()): Promise<void> {
    const existing = this.rows.get(id);
    if (!existing) return;
    this.rows.set(id, { ...existing, deletedAt: at, updatedAt: at });
    this.notify();
  }

  observe(cb: (items: T[]) => void): () => void {
    this.listeners.add(cb);
    cb(this.live());
    return () => {
      this.listeners.delete(cb);
    };
  }

  clear() {
    this.rows.clear();
    this.notify();
  }
}

type InMemoryRepositories = {
  [K in EntityName]: InMemoryEntityRepository<Synced<FinanceEntities[K]>>;
};

/**
 * Implementação em memória do contrato: referência para testes e para quem for
 * escrever outro provedor (ex.: `RestFinanceRepository`).
 */
export class InMemoryFinanceRepository implements FinanceRepository {
  readonly fixedExpenses = new InMemoryEntityRepository<Synced<FinanceEntities['fixedExpenses']>>();
  readonly variableExpenses = new InMemoryEntityRepository<
    Synced<FinanceEntities['variableExpenses']>
  >();
  readonly installments = new InMemoryEntityRepository<Synced<FinanceEntities['installments']>>();
  readonly revenues = new InMemoryEntityRepository<Synced<FinanceEntities['revenues']>>();
  readonly monthOverrides = new InMemoryEntityRepository<
    Synced<FinanceEntities['monthOverrides']>
  >();
  readonly cards = new InMemoryEntityRepository<Synced<FinanceEntities['cards']>>();

  private settingsValue: Settings | null = null;
  private metaValue: Meta | null = null;

  readonly settings = {
    get: async () => (this.settingsValue ? copy(this.settingsValue) : null),
    put: async (settings: Settings) => {
      this.settingsValue = { ...(this.settingsValue ?? {}), ...copy(settings) };
    },
  };

  readonly meta = {
    get: async () => (this.metaValue ? copy(this.metaValue) : null),
    put: async (meta: Meta) => {
      this.metaValue = { ...(this.metaValue ?? {}), ...copy(meta) };
    },
  };

  private get entityRepos(): InMemoryRepositories {
    return this;
  }

  async replaceAll(snapshot: FinanceSnapshot): Promise<void> {
    await this.clearAll();
    for (const name of ENTITY_NAMES) {
      await this.putSnapshotEntity(name, snapshot);
    }
    this.settingsValue = copy(snapshot.settings);
    this.metaValue = copy(snapshot.meta);
  }

  private async putSnapshotEntity<K extends EntityName>(name: K, snapshot: FinanceSnapshot) {
    const repos: InMemoryRepositories = this.entityRepos;
    const repo: EntityRepository<Synced<FinanceEntities[K]>> = repos[name];
    const lists: SyncedLists = snapshot;
    await repo.putMany(lists[name]);
  }

  async clearAll(): Promise<void> {
    ENTITY_NAMES.forEach((name) => this.entityRepos[name].clear());
    this.settingsValue = null;
    this.metaValue = null;
  }
}
