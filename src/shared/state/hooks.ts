import { useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { FinanceEntities } from '../domain/types';
import type { CrudEntity, FinanceActions, FinanceStore, StoreState } from './financeStore';
import { FinanceStoreContext } from './StoreProvider';

export function useFinanceStore(): FinanceStore {
  const store = useContext(FinanceStoreContext);
  if (!store) throw new Error('useFinanceStore precisa estar dentro de <StoreProvider>');
  return store;
}

/**
 * Lê uma fatia do store; o componente só re-renderiza quando o valor selecionado muda
 * (por referência). Seletores que montam objetos precisam ser memoizados (`memoizeByRefs`).
 */
export function useFinanceSelector<T>(selector: (state: StoreState) => T): T {
  const store = useFinanceStore();
  const getSnapshot = () => selector(store.getState());
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

/** Ações estáveis: a mesma referência durante toda a vida do store. */
export function useFinanceActions(): FinanceActions {
  return useFinanceStore().actions;
}

export interface EntityActions<K extends CrudEntity> {
  add: (data: Partial<FinanceEntities[K]>) => void;
  update: (id: string, updates: Partial<FinanceEntities[K]>) => void;
  remove: (id: string) => void;
}

/** Ações de CRUD já ligadas a uma entidade (referências estáveis). */
export function useEntityActions<K extends CrudEntity>(entity: K): EntityActions<K> {
  const actions = useFinanceActions();
  return useMemo(
    () => ({
      add: (data) => actions.add(entity, data),
      update: (id, updates) => actions.update(entity, id, updates),
      remove: (id) => actions.remove(entity, id),
    }),
    [actions, entity]
  );
}

/** Aplica o tema do store em `<html data-theme>` (e no body, por compatibilidade). */
export function useThemeSync() {
  const theme = useFinanceSelector((state) => state.data.settings.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.body.dataset.theme = theme;
  }, [theme]);
}
