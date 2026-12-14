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
}

type PendingEntities = { [K in EntityName]?: Map<string, Synced<FinanceEntities[K]>> };

/**
 * Fila serial de escrita incremental: só os itens alterados chegam ao repositório,
 * em lotes por entidade, depois de `delayMs` sem novas mudanças.
 */
export function createWriteQueue(
  repo: FinanceRepository,
  delayMs = 250,
  retryDelayMs = 5000
): WriteQueue {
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
      () => setError(null),
      (error: unknown) => {
        console.error('Falha ao gravar dados financeiros:', error);
        requeue(batch, settings, meta);
        setError(error ?? new Error('Falha ao gravar'));
        if (timer === null) schedule(retryDelayMs);
      }
    );
  };

  const schedule = (wait = delayMs) => {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      void writePending();
    }, wait);
  };

  return {
    put(entity, item) {
      const bucket = (pending[entity] ??= new Map()) as Map<string, typeof item>;
      bucket.set(item.id, item);
      schedule();
    },
    putSettings(settings) {
      pendingSettings = settings;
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
      setError(null);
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
