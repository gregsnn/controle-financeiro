import type { FinanceState } from '../domain/types';
import { financeRepository } from '../lib/persistence/storage';

export interface PersistQueue<T> {
  /** Agenda a gravação de `state` (debounce): só o último estado agendado é gravado. */
  schedule(state: T): void;
  /** Descarta a gravação agendada que ainda não começou. */
  cancel(): void;
  /** Grava agora o que estiver agendado e espera todas as escritas em curso. */
  flush(): Promise<void>;
  /** Executa `op` depois das escritas em curso, sem sobreposição. */
  run<R>(op: () => Promise<R>): Promise<R>;
}

/**
 * Fila serial de persistência: nenhuma escrita roda em paralelo com outra,
 * então um save debounced nunca sobrescreve um import ou reset que veio depois.
 */
export function createPersistQueue<T>(
  save: (state: T) => Promise<void>,
  delayMs = 250
): PersistQueue<T> {
  let pending: { state: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const run = <R>(op: () => Promise<R>): Promise<R> => {
    const result = tail.then(op);
    tail = result.catch(() => undefined);
    return result;
  };

  const writePending = (): Promise<void> => {
    clearTimer();
    if (!pending) return Promise.resolve();
    const { state } = pending;
    pending = null;
    return run(() => save(state)).catch((error: unknown) => {
      console.error('Failed to save finance state:', error);
    });
  };

  return {
    schedule(state) {
      pending = { state };
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        void writePending();
      }, delayMs);
    },
    cancel() {
      clearTimer();
      pending = null;
    },
    async flush() {
      await writePending();
      await tail;
    },
    run,
  };
}

export const persistQueue: PersistQueue<FinanceState> = createPersistQueue((state) =>
  financeRepository.saveState(state)
);
