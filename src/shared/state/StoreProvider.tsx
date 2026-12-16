import { createContext, useEffect, useState, type ReactNode } from 'react';
import { DexieFinanceRepository } from '../persistence/dexie/dexieFinanceRepository';
import { createFinanceStore, type FinanceStore } from './financeStore';
import { createWriteQueue, installLifecycleFlush } from './writeQueue';

export const FinanceStoreContext = createContext<FinanceStore | null>(null);

let defaultStore: FinanceStore | null = null;

/**
 * Store padrão do app (um só por página, mesmo com StrictMode/HMR): Dexie local e
 * fila de escrita com flush no ciclo de vida da página.
 */
export function getDefaultFinanceStore(): FinanceStore {
  if (!defaultStore) {
    const repo = new DexieFinanceRepository();
    const queue = createWriteQueue(repo, undefined, undefined, {
      journalStorage: typeof window !== 'undefined' ? window.localStorage : null,
    });
    installLifecycleFlush(queue);
    defaultStore = createFinanceStore(repo, { queue });
  }
  return defaultStore;
}

interface StoreProviderProps {
  children: ReactNode;
  /** Store injetado (testes); sem ele, usa o padrão com Dexie. */
  store?: FinanceStore;
}

export function StoreProvider({ children, store: injected }: StoreProviderProps) {
  const [store] = useState(() => injected ?? getDefaultFinanceStore());

  useEffect(() => {
    void store.actions.hydrate();
  }, [store]);

  // O app pode ficar aberto (ou em segundo plano) depois da meia-noite: ao voltar, recalcula
  // hoje. Com servidor, também traz o que mudou em outro aparelho.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      store.actions.refreshToday();
      void store.actions.pull();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onVisibilityChange);
    };
  }, [store]);

  return <FinanceStoreContext.Provider value={store}>{children}</FinanceStoreContext.Provider>;
}
