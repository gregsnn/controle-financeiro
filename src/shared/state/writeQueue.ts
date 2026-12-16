import type { EntityName, FinanceEntities, Meta, Settings, Synced } from '../domain/types';
import type {
  EntityRepositories,
  EntityRepository,
  FinanceRepository,
} from '../persistence/financeRepository';

export interface WriteQueue {
  /** Agenda a gravação do item (coalescida por `entidade:id`; vale a última versão). */
  put<K extends EntityName>(entity: K, item: Synced<FinanceEntities[K]>): void;
  putSettings(settings: Settings): void;
  putMeta(meta: Meta): void;
  /** Descarta o que foi agendado e ainda não começou a gravar. */
  cancel(): void;
  /** Grava agora o pendente e espera todas as escritas em curso. */
  flush(): Promise<void>;
  /** Executa `op` depois das escritas em curso, sem sobreposição. */
  run<R>(op: () => Promise<R>): Promise<R>;
  /** Erro da última gravação (`null` quando a última deu certo). */
  getError(): unknown;
  /** Avisa quando o estado de erro muda (falhou ou voltou a gravar). */
  subscribe(listener: () => void): () => void;
  /**
   * Copia, de forma síncrona, o que ainda não chegou ao banco para um diário no
   * `localStorage` (a página pode fechar antes de a gravação assíncrona terminar).
   */
  journal?(): void;
  /** Regrava o diário deixado por uma página que fechou antes de gravar (na carga). */
  recover?(): Promise<void>;
  /** O item ainda não foi confirmado pelo banco (a versão local vale mais que a remota). */
  isUnsaved(entity: EntityName, id: string): boolean;
  hasUnsavedSettings(): boolean;
  /**
   * Encerra a fila (sair da conta, sessão expirada): guarda o pendente no diário para a
   * próxima carga e para de gravar e de tentar de novo.
   */
  close(): void;
}

/** Chave do diário de gravações pendentes (DADOS-13). */
export const WRITE_JOURNAL_KEY = 'cf.pendingWrites.v1';

type JournalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface JournalEntry {
  entity: EntityName;
  item: Synced<FinanceEntities[EntityName]>;
}

interface JournalPayload {
  entities: JournalEntry[];
  settings: Settings | null;
}

export interface WriteQueueOptions {
  /** Onde guardar o diário síncrono (sem ele, não há diário: testes e outros repos). */
  journalStorage?: JournalStorage | null;
  /** Chave do diário (uma por conta no modo com servidor). */
  journalKey?: string;
  /**
   * Na recuperação, regrava tudo do diário sem comparar `updatedAt` (com servidor, o
   * relógio é do servidor e não dá para comparar com o do aparelho).
   */
  recoverOverwrite?: boolean;
}

type PendingEntities = { [K in EntityName]?: Map<string, Synced<FinanceEntities[K]>> };

/**
 * Fila serial de escrita incremental: só os itens alterados chegam ao repositório,
 * em lotes por entidade, depois de `delayMs` sem novas mudanças.
 */
export function createWriteQueue(
  repo: FinanceRepository,
  delayMs = 250,
  retryDelayMs = 5000,
  options: WriteQueueOptions = {}
): WriteQueue {
  const journalStorage = options.journalStorage ?? null;
  const journalKey = options.journalKey ?? WRITE_JOURNAL_KEY;
  let closed = false;
  /** Tudo que foi agendado e ainda não foi confirmado pelo banco (pendente ou gravando). */
  const unsaved = new Map<string, JournalEntry>();
  let unsavedSettings: Settings | null = null;
  let pending: PendingEntities = {};
  let pendingSettings: Settings | null = null;
  let pendingMeta: Meta | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let tail: Promise<unknown> = Promise.resolve();
  let lastError: unknown = null;
  const listeners = new Set<() => void>();

  const setError = (error: unknown) => {
    if (error === lastError) return;
    lastError = error;
    listeners.forEach((listener) => listener());
  };

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const run = <R>(op: () => Promise<R>): Promise<R> => {
    const result = tail.then(op);
    tail = result.catch(() => undefined);
    return result;
  };

  const writeEntity = async <K extends EntityName>(
    entity: K,
    items: Map<string, Synced<FinanceEntities[K]>> | undefined
  ) => {
    if (!items || items.size === 0) return;
    const repos: EntityRepositories = repo;
    const target: EntityRepository<Synced<FinanceEntities[K]>> = repos[entity];
    await target.putMany([...items.values()]);
  };

  /** Devolve o lote que falhou ao pendente, sem sobrescrever versões mais novas. */
  const requeue = (batch: PendingEntities, settings: Settings | null, meta: Meta | null) => {
    for (const entity of Object.keys(batch) as EntityName[]) {
      const failed = batch[entity] as Map<string, Synced<FinanceEntities[EntityName]>> | undefined;
      if (!failed) continue;
      const bucket = (pending[entity] ??= new Map()) as Map<
        string,
        Synced<FinanceEntities[EntityName]>
      >;
      failed.forEach((item, id) => {
        if (!bucket.has(id)) bucket.set(id, item);
      });
    }
    pendingSettings ??= settings;
    pendingMeta ??= meta;
  };

  const writePending = (): Promise<void> => {
    clearTimer();
    const batch = pending;
    const settings = pendingSettings;
    const meta = pendingMeta;
    pending = {};
    pendingSettings = null;
    pendingMeta = null;
    const hasEntities = Object.values(batch).some((items) => items && items.size > 0);
    if (!hasEntities && !settings && !meta) return Promise.resolve();

    return run(async () => {
      for (const entity of Object.keys(batch) as EntityName[]) {
        await writeEntity(entity, batch[entity]);
      }
      if (settings) await repo.settings.put(settings);
      if (meta) await repo.meta.put(meta);
    }).then(
      () => {
        markSaved(batch, settings);
        setError(null);
      },
      (error: unknown) => {
        console.error('Falha ao gravar dados financeiros:', error);
        requeue(batch, settings, meta);
        setError(error ?? new Error('Falha ao gravar'));
        if (timer === null) schedule(retryDelayMs);
      }
    );
  };

  /** Tira do diário o que acabou de gravar (se não houve versão mais nova depois). */
  const markSaved = (batch: PendingEntities, settings: Settings | null) => {
    for (const entity of Object.keys(batch) as EntityName[]) {
      batch[entity]?.forEach((item, id) => {
        const key = `${entity}:${id}`;
        if (unsaved.get(key)?.item === item) unsaved.delete(key);
      });
    }
    if (settings && unsavedSettings === settings) unsavedSettings = null;
    if (journalStorage && unsaved.size === 0 && unsavedSettings === null) {
      try {
        journalStorage.removeItem(journalKey);
      } catch {
        // Diário é best-effort.
      }
    }
  };

  const journal = () => {
    if (!journalStorage) return;
    try {
      if (unsaved.size === 0 && unsavedSettings === null) {
        journalStorage.removeItem(journalKey);
        return;
      }
      const payload: JournalPayload = {
        entities: [...unsaved.values()],
        settings: unsavedSettings,
      };
      journalStorage.setItem(journalKey, JSON.stringify(payload));
    } catch {
      // Sem espaço ou sem localStorage: segue só com a gravação normal.
    }
  };

  const recover = async () => {
    if (!journalStorage) return;
    let payload: JournalPayload | null = null;
    try {
      const raw = journalStorage.getItem(journalKey);
      payload = raw ? (JSON.parse(raw) as JournalPayload) : null;
    } catch {
      payload = null;
    }
    if (payload && Array.isArray(payload.entities)) {
      const repos: EntityRepositories = repo;
      const byEntity = new Map<EntityName, Synced<FinanceEntities[EntityName]>[]>();
      payload.entities.forEach(({ entity, item }) => {
        if (!item || typeof item.id !== 'string' || !(entity in repos)) return;
        byEntity.set(entity, [...(byEntity.get(entity) ?? []), item]);
      });
      for (const [entity, items] of byEntity) {
        const target: EntityRepository<Synced<FinanceEntities[EntityName]>> = repos[entity];
        if (options.recoverOverwrite) {
          await target.putMany(items);
          continue;
        }
        // Só regrava o que é mais novo que o que já está no banco.
        const stored = new Map(
          (await target.list({ includeDeleted: true })).map((item) => [item.id, item])
        );
        const newer = items.filter((item) => {
          const current = stored.get(item.id);
          return !current || String(current.updatedAt ?? '') <= String(item.updatedAt ?? '');
        });
        if (newer.length > 0) await target.putMany(newer);
      }
      if (payload.settings) await repo.settings.put(payload.settings);
    }
    try {
      journalStorage.removeItem(journalKey);
    } catch {
      // best-effort
    }
  };

  const schedule = (wait = delayMs) => {
    clearTimer();
    if (closed) return;
    timer = setTimeout(() => {
      timer = null;
      void writePending();
    }, wait);
  };

  return {
    put(entity, item) {
      const bucket = (pending[entity] ??= new Map()) as Map<string, typeof item>;
      bucket.set(item.id, item);
      unsaved.set(`${entity}:${item.id}`, { entity, item });
      schedule();
    },
    putSettings(settings) {
      pendingSettings = settings;
      unsavedSettings = settings;
      schedule();
    },
    putMeta(meta) {
      pendingMeta = meta;
      schedule();
    },
    cancel() {
      clearTimer();
      pending = {};
      pendingSettings = null;
      pendingMeta = null;
      unsaved.clear();
      unsavedSettings = null;
      journal();
      setError(null);
    },
    journal,
    recover,
    isUnsaved: (entity, id) => unsaved.has(`${entity}:${id}`),
    hasUnsavedSettings: () => unsavedSettings !== null,
    close() {
      journal();
      clearTimer();
      closed = true;
    },
    async flush() {
      await writePending();
      await tail;
    },
    run,
    getError: () => lastError,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let lifecycleInstalled: WriteQueue | null = null;

/**
 * Grava o pendente quando a página é escondida ou fechada. Registrado uma única vez
 * por fila (flag de módulo: StrictMode e HMR não duplicam listeners).
 */
export function installLifecycleFlush(queue: WriteQueue): () => void {
  if (lifecycleInstalled === queue) return () => {};
  lifecycleInstalled = queue;

  const flush = () => {
    // DADOS-13: a gravação no IndexedDB é assíncrona e um recarregamento logo depois de
    // salvar a interrompia. O diário síncrono garante o lançamento na próxima carga.
    queue.journal?.();
    queue.flush().catch((error: unknown) => {
      console.warn('Falha ao gravar o pendente:', error);
    });
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flush();
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', flush);
  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', flush);
    if (lifecycleInstalled === queue) lifecycleInstalled = null;
  };
}
