import {
  changeMonth,
  diffCards,
  removeById,
  sortCards,
  upsertManyById,
  type OverrideIdentity,
  type UpsertOverrideParams,
} from '../domain/reducers';
import type {
  CardBillItem,
  EntityName,
  FinanceData,
  FinanceEntities,
  MonthOverride,
  Theme,
} from '../domain/types';
import { toLocalDate, toMonthKey } from '../lib/dates';
import type { FinanceRepository } from '../persistence/financeRepository';
import { emptyFinanceData } from '../persistence/schema';
import { createEntityActions } from './entityActions';
import { loadFinanceData, stamp, toSnapshot, type CrudEntity, type EntityLists } from './storeData';
import { createWriteQueue, type WriteQueue } from './writeQueue';

export type { CrudEntity } from './storeData';

export type StoreStatus = 'loading' | 'ready' | 'error';

export interface StoreState {
  status: StoreStatus;
  data: FinanceData;
  /** Mês visualizado (`YYYY-MM`). Não persiste: o app abre sempre no mês corrente. */
  viewMonth: string;
  /** Data local de hoje (`YYYY-MM-DD`), base da margem e do ciclo dos cartões. */
  today: string;
  /** A última gravação no navegador falhou (as alterações seguem pendentes). */
  saveFailed: boolean;
}

export interface FinanceActions {
  hydrate(): Promise<void>;
  changeMonth(step: number): void;
  /**
   * Recalcula `today` (o app pode ficar aberto depois da meia-noite). Se o mês visto
   * era o corrente, acompanha a virada de mês. Devolve o `today` atualizado.
   */
  refreshToday(): string;
  setTheme(theme: Theme): void;
  /** Guarda o dia do último backup baixado (USO-22). */
  markBackup(day: string): void;
  setCardBills(cards: CardBillItem[]): void;
  add<K extends CrudEntity>(entity: K, data: Partial<FinanceEntities[K]>): void;
  update<K extends CrudEntity>(entity: K, id: string, updates: Partial<FinanceEntities[K]>): void;
  /**
   * Variável: exclusão lógica (`deletedAt`). Fixa/receita: encerramento por `endMonth`.
   * Parcela: encerramento por `closedAt` e exclusão lógica dos overrides de pagamento.
   */
  remove(entity: CrudEntity, id: string): void;
  /** Exclusão lógica de qualquer entidade de CRUD (desfazer um lançamento recém-criado). */
  discard(entity: CrudEntity, id: string): void;
  /** Devolve um item excluído (o "Desfazer" depois de excluir). */
  restore<K extends CrudEntity>(entity: K, item: FinanceEntities[K]): void;
  upsertMonthOverride(params: UpsertOverrideParams): void;
  clearMonthOverride(identity: OverrideIdentity): void;
  /** Devolve ajustes do mês como estavam (o "Desfazer" de encerrar ou excluir). */
  restoreOverrides(items: MonthOverride[]): void;
  /** Grava pelo repositório, espera terminar e só então troca o estado em memória. */
  importBackup(data: FinanceData): Promise<void>;
  reset(): Promise<void>;
  /** Grava o pendente (antes de exportar). */
  flush(): Promise<void>;
}

export interface FinanceStore {
  getState(): StoreState;
  subscribe(listener: () => void): () => void;
  actions: FinanceActions;
}

export interface FinanceStoreOptions {
  now?: () => Date;
  queue?: WriteQueue;
  writeDelayMs?: number;
}

export function createFinanceStore(
  repo: FinanceRepository,
  opts: FinanceStoreOptions = {}
): FinanceStore {
  const now = opts.now ?? (() => new Date());
  const queue = opts.queue ?? createWriteQueue(repo, opts.writeDelayMs);
  const listeners = new Set<() => void>();
  let state: StoreState = {
    status: 'loading',
    data: emptyFinanceData(),
    viewMonth: toMonthKey(now()),
    today: toLocalDate(now()),
    saveFailed: false,
  };
  let hydration: Promise<void> | null = null;
  const pendingActions: Array<() => void> = [];

  const set = (partial: Partial<StoreState>) => {
    state = { ...state, ...partial };
    listeners.forEach((listener) => listener());
  };

  const setData = (data: Partial<FinanceData>) => set({ data: { ...state.data, ...data } });

  /** Ações de dados antes da hidratação entram em fila; com erro de carga, são ignoradas. */
  const whenReady = (op: () => void) => {
    if (state.status === 'ready') op();
    else if (state.status === 'loading') pendingActions.push(op);
    else console.warn('Dados não carregados: alteração ignorada.');
  };

  /** Aplica a mudança na fatia e agenda a gravação só dos itens alterados. */
  const commit = <K extends EntityName>(
    entity: K,
    upserts: FinanceEntities[K][],
    deletedIds: string[] = []
  ) => {
    const at = now().toISOString();
    const lists: EntityLists = state.data;
    const current = lists[entity];
    const stamped = upserts.map((item) => stamp(item, at));
    const deleted = current
      .filter((item) => deletedIds.includes(item.id))
      .map((item) => stamp(item, at, true));
    const next = removeById(upsertManyById(current, stamped), deletedIds);
    setData({ [entity]: next } as Partial<FinanceData>);
    [...stamped, ...deleted].forEach((item) => queue.put(entity, item));
  };

  const hydrate = async () => {
    // Regrava o que uma página anterior deixou no diário antes de fechar (DADOS-13).
    await queue.recover?.().catch((error: unknown) => {
      console.warn('Falha ao recuperar gravações pendentes:', error);
    });
    const { data, storedMeta } = await loadFinanceData(repo);
    set({ status: 'ready', data });
    if (!storedMeta) queue.putMeta(data.meta);
    pendingActions.splice(0).forEach((op) => op());
  };

  const actions: FinanceActions = {
    hydrate() {
      hydration ??= hydrate().catch((error: unknown) => {
        console.error('Falha ao carregar os dados:', error);
        pendingActions.length = 0;
        set({ status: 'error' });
      });
      return hydration;
    },

    changeMonth(step) {
      set({ viewMonth: changeMonth(state.viewMonth, step), today: toLocalDate(now()) });
    },

    refreshToday() {
      const today = toLocalDate(now());
      if (today === state.today) return today;
      const wasCurrentMonth = state.viewMonth === state.today.slice(0, 7);
      set({ today, viewMonth: wasCurrentMonth ? toMonthKey(now()) : state.viewMonth });
      return today;
    },

    setTheme(theme) {
      whenReady(() => {
        const settings = { ...state.data.settings, theme };
        setData({ settings });
        queue.putSettings(settings);
      });
    },

    markBackup(day) {
      whenReady(() => {
        const settings = { ...state.data.settings, lastBackupAt: day };
        setData({ settings });
        queue.putSettings(settings);
      });
    },

    setCardBills(nextCards) {
      whenReady(() => {
        const { list, changed, removedIds } = diffCards(state.data.cards, nextCards);
        const at = now().toISOString();
        const stampedChanged = new Map(changed.map((card) => [card.id, stamp(card, at)]));
        const removed = state.data.cards
          .filter((card) => removedIds.includes(card.id))
          .map((card) => stamp(card, at, true));
        setData({ cards: list.map((card) => stampedChanged.get(card.id) ?? card) });
        [...stampedChanged.values(), ...removed].forEach((card) => queue.put('cards', card));
      });
    },

    ...createEntityActions({ getState: () => state, whenReady, commit }),

    async importBackup(data) {
      const snapshot = toSnapshot(data, now().toISOString());
      // Grava antes o pendente: se a importação falhar, nenhuma edição se perde.
      await queue.flush();
      await queue.run(() => repo.replaceAll(snapshot));
      // Escritas agendadas durante o import são de dados anteriores a ele: descarta.
      queue.cancel();
      set({ status: 'ready', data: { ...snapshot, cards: sortCards(snapshot.cards) } });
    },

    async reset() {
      await queue.flush();
      await queue.run(() => repo.clearAll());
      queue.cancel();
      const empty = emptyFinanceData();
      const data = { ...empty, meta: { ...empty.meta, lastResetAt: now().toISOString() } };
      set({ status: 'ready', data });
      queue.putMeta(data.meta);
    },

    flush() {
      return queue.flush();
    },
  };

  queue.subscribe(() => set({ saveFailed: queue.getError() !== null }));

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    actions,
  };
}
