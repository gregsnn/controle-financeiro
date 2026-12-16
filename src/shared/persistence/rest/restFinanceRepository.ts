import type {
  ApiEntity,
  ApiEntityName,
  ApiImport,
  ApiMeta,
  ApiSettings,
  ApiSnapshot,
} from '../../api/contract';
import { MAX_BATCH } from '../../api/limits';
import {
  ENTITY_NAMES,
  type EntityName,
  type FinanceEntities,
  type Meta,
  type Settings,
  type Synced,
} from '../../domain/types';
import type {
  EntityRepositories,
  EntityRepository,
  FinanceRepository,
  FinanceSnapshot,
  ListOptions,
  RemoteChanges,
  RemoteSync,
} from '../financeRepository';
import type { ApiClient } from './apiClient';
import { MAPPERS, settingsFromApi, settingsToApi } from './mapping';

type Item<K extends EntityName> = Synced<FinanceEntities[K]>;

function query(opts: ListOptions = {}): string {
  const params = new URLSearchParams();
  if (opts.since) params.set('since', opts.since);
  if (opts.includeDeleted) params.set('includeDeleted', 'true');
  const text = params.toString();
  return text ? `?${text}` : '';
}

function entityRepository<K extends EntityName & ApiEntityName>(
  api: ApiClient,
  name: K
): EntityRepository<Item<K>> {
  const mapper = MAPPERS[name] as unknown as {
    toApi(item: Item<K>): unknown;
    fromApi(item: ApiEntity<K>): Item<K>;
  };
  const listeners = new Set<(items: Item<K>[]) => void>();

  const list = async (opts?: ListOptions) => {
    const { items } = await api<{ items: ApiEntity<K>[] }>(`/data/${name}${query(opts)}`);
    return items.map((item) => mapper.fromApi(item));
  };

  // Só as mudanças feitas por este app; mudanças de outros aparelhos chegam pelo `since`.
  const notify = async () => {
    if (listeners.size === 0) return;
    const items = await list();
    listeners.forEach((listener) => listener(items));
  };

  const putMany = async (items: Item<K>[]) => {
    for (let start = 0; start < items.length; start += MAX_BATCH) {
      const batch = items.slice(start, start + MAX_BATCH).map((item) => mapper.toApi(item));
      await api(`/data/${name}`, { method: 'PUT', body: { items: batch } });
    }
    await notify();
  };

  return {
    list,
    put: (item) => putMany([item]),
    putMany: async (items) => {
      if (items.length > 0) await putMany(items);
    },
    async delete(id) {
      await api(`/data/${name}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await notify();
    },
    observe(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
}

/**
 * `FinanceRepository` sobre a API própria. O servidor é dono dos instantes (`updatedAt`,
 * `deletedAt`) e da meta: o que o app manda nesses campos só diz "excluído ou não".
 */
export class RestFinanceRepository implements FinanceRepository, RemoteSync {
  readonly fixedExpenses: EntityRepositories['fixedExpenses'];
  readonly variableExpenses: EntityRepositories['variableExpenses'];
  readonly installments: EntityRepositories['installments'];
  readonly revenues: EntityRepositories['revenues'];
  readonly monthOverrides: EntityRepositories['monthOverrides'];
  readonly cards: EntityRepositories['cards'];
  readonly settings: FinanceRepository['settings'];
  readonly meta: FinanceRepository['meta'];
  private readonly api: ApiClient;

  constructor(api: ApiClient) {
    this.api = api;
    this.fixedExpenses = entityRepository(api, 'fixedExpenses');
    this.variableExpenses = entityRepository(api, 'variableExpenses');
    this.installments = entityRepository(api, 'installments');
    this.revenues = entityRepository(api, 'revenues');
    this.monthOverrides = entityRepository(api, 'monthOverrides');
    this.cards = entityRepository(api, 'cards');
    this.settings = {
      get: async () => settingsFromApi(await api<ApiSettings>('/data/settings')),
      put: async (settings: Settings) => {
        await api('/data/settings', { method: 'PUT', body: settingsToApi(settings) });
      },
    };
    this.meta = {
      get: async (): Promise<Meta> => api<ApiMeta>('/data/meta'),
      // A meta é do servidor (data de criação da conta, último "apagar tudo").
      put: async () => undefined,
    };
  }

  /** Tudo numa chamada (`since` nulo) ou só o que mudou depois de `since`, com excluídos. */
  async pull(since: string | null): Promise<RemoteChanges> {
    const path = since ? `/data?since=${encodeURIComponent(since)}` : '/data';
    const snapshot = await this.api<ApiSnapshot>(path);
    const lists = Object.fromEntries(
      ENTITY_NAMES.map((name) => [
        name,
        (snapshot[name] as unknown[]).map((item) =>
          (MAPPERS[name] as unknown as { fromApi(value: unknown): unknown }).fromApi(item)
        ),
      ])
    ) as RemoteChanges['lists'];
    return {
      lists,
      settings: settingsFromApi(snapshot.settings),
      meta: snapshot.meta,
      cursor: snapshot.cursor,
    };
  }

  async replaceAll(snapshot: FinanceSnapshot): Promise<void> {
    const body = {
      ...Object.fromEntries(
        ENTITY_NAMES.map((name) => [
          name,
          (snapshot[name] as Item<typeof name>[]).map((item) =>
            (MAPPERS[name] as unknown as { toApi(value: unknown): unknown }).toApi(item)
          ),
        ])
      ),
      settings: settingsToApi(snapshot.settings),
    } as ApiImport;
    await this.api('/data/import', { method: 'POST', body });
  }

  async clearAll(): Promise<void> {
    await this.api('/data/reset', { method: 'POST' });
  }
}
