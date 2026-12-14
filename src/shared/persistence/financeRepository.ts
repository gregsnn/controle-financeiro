import type {
  EntityName,
  FinanceData,
  FinanceEntities,
  Meta,
  Settings,
  SyncMeta,
  Synced,
} from '../domain/types';

export interface ListOptions {
  /** Inclui registros com `deletedAt` (padrão: só os vivos). */
  includeDeleted?: boolean;
  /** Só registros com `updatedAt` posterior a este instante ISO. */
  since?: string;
}

/**
 * Operações por entidade. Sem regra de negócio: quem chama já entrega o item
 * carimbado (`updatedAt`/`deletedAt`). Pensado para trocar Dexie por uma API REST
 * (`GET /entities?since=`, `PUT /entities/:id`, `DELETE` lógico).
 */
export interface EntityRepository<T extends SyncMeta> {
  list(opts?: ListOptions): Promise<T[]>;
  put(item: T): Promise<void>;
  putMany(items: T[]): Promise<void>;
  /** Exclusão lógica: grava `deletedAt` (e `updatedAt`) com `at`. */
  delete(id: string, at?: string): Promise<void>;
  /** Notifica a lista viva a cada mudança; devolve a função para parar. */
  observe(cb: (items: T[]) => void): () => void;
}

export type EntityRepositories = {
  [K in EntityName]: EntityRepository<Synced<FinanceEntities[K]>>;
};

/** Dados completos já carimbados, como gravados no repositório. */
export type SyncedLists = { [K in EntityName]: Synced<FinanceEntities[K]>[] };
export type FinanceSnapshot = SyncedLists & { settings: Settings; meta: Meta };

export interface FinanceRepository extends EntityRepositories {
  settings: { get(): Promise<Settings | null>; put(settings: Settings): Promise<void> };
  meta: { get(): Promise<Meta | null>; put(meta: Meta): Promise<void> };
  /** Substitui tudo numa única transação (import). */
  replaceAll(snapshot: FinanceSnapshot): Promise<void>;
  /** Esvazia todas as tabelas numa transação, mantendo o banco e o schema. */
  clearAll(): Promise<void>;
}

export type { FinanceData };
