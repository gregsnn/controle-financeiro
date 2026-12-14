import { OVERRIDE_TYPES } from '../domain/constants';
import {
  createDefaultFixedExpense,
  createDefaultInstallment,
  createDefaultRevenue,
  createDefaultVariableExpense,
} from '../domain/factories';
import {
  normalizeFixedExpense,
  normalizeInstallment,
  normalizeRevenue,
  normalizeVariableExpense,
} from '../domain/normalizers';
import {
  buildOverride,
  changeMonth,
  closeFixedExpense,
  closeInstallment,
  closeRevenue,
  diffCards,
  findMatchingOverrides,
  patchItem,
  removeById,
  sortCards,
  upsertManyById,
  type OverrideIdentity,
  type UpsertOverrideParams,
} from '../domain/reducers';
import {
  type CardBillItem,
  type EntityName,
  type FinanceData,
  type FinanceEntities,
  type Synced,
  type Theme,
} from '../domain/types';
import { toLocalDate, toMonthKey } from '../lib/dates';
import { createFinanceId } from '../lib/ids';
import type { FinanceRepository, FinanceSnapshot } from '../persistence/financeRepository';
import { emptyFinanceData } from '../persistence/schema';
import { createWriteQueue, type WriteQueue } from './writeQueue';

export type StoreStatus = 'loading' | 'ready' | 'error';

export interface StoreState {
  status: StoreStatus;
  data: FinanceData;
  /** Mês visualizado (`YYYY-MM`). Não persiste: o app abre sempre no mês corrente. */
  viewMonth: string;
  /** Data local de hoje (`YYYY-MM-DD`), base da margem e do ciclo dos cartões. */
  today: string;
}

/** Entidades com CRUD direto pela UI. */
export type CrudEntity = 'fixedExpenses' | 'variableExpenses' | 'installments' | 'revenues';

export interface FinanceActions {
  hydrate(): Promise<void>;
  changeMonth(step: number): void;
  setTheme(theme: Theme): void;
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

type EntityLists = { [K in EntityName]: FinanceEntities[K][] };

const FACTORIES: { [K in CrudEntity]: (data: Partial<FinanceEntities[K]>) => FinanceEntities[K] } =
  {
    fixedExpenses: createDefaultFixedExpense,
    variableExpenses: createDefaultVariableExpense,
    installments: createDefaultInstallment,
    revenues: createDefaultRevenue,
  };

const toRecord = (item: object): Record<string, unknown> => ({ ...item });

function stamp<T extends { id: string; deletedAt?: string | null }>(
  item: T,
  at: string,
  deleted = false
): Synced<T> {
  return { ...item, updatedAt: at, deletedAt: deleted ? at : (item.deletedAt ?? null) };
}

function toSnapshot(data: FinanceData, at: string): FinanceSnapshot {
  const lists: EntityLists = data;
  const stampAll = <K extends EntityName>(name: K): Synced<FinanceEntities[K]>[] =>
    lists[name].map((item) => stamp(item, item.updatedAt ?? at));
  return {
    fixedExpenses: stampAll('fixedExpenses'),
    variableExpenses: stampAll('variableExpenses'),
    installments: stampAll('installments'),
    revenues: stampAll('revenues'),
    monthOverrides: stampAll('monthOverrides'),
    cards: stampAll('cards'),
    settings: data.settings,
    meta: data.meta,
  };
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

  const findItem = <K extends CrudEntity>(entity: K, id: string) => {
    const lists: EntityLists = state.data;
    return lists[entity].find((item) => item.id === id);
  };

  const hydrate = async () => {
    const [
      fixedExpenses,
      variableExpenses,
      installments,
      revenues,
      monthOverrides,
      cards,
      settings,
      meta,
    ] = await Promise.all([
      repo.fixedExpenses.list(),
      repo.variableExpenses.list(),
      repo.installments.list(),
      repo.revenues.list(),
      repo.monthOverrides.list(),
      repo.cards.list(),
      repo.settings.get(),
      repo.meta.get(),
    ]);
    const empty = emptyFinanceData();
    const data: FinanceData = {
      fixedExpenses: fixedExpenses.map((item) => normalizeFixedExpense(toRecord(item))),
      variableExpenses: variableExpenses.map((item) => normalizeVariableExpense(toRecord(item))),
      installments: installments.map((item) => normalizeInstallment(toRecord(item))),
      revenues: revenues.map((item) => normalizeRevenue(toRecord(item))),
      monthOverrides,
      cards: sortCards(cards),
      settings: { theme: settings?.theme === 'dark' ? 'dark' : empty.settings.theme },
      meta: meta ? { ...empty.meta, ...meta } : empty.meta,
    };
    set({ status: 'ready', data });
    if (!meta) queue.putMeta(data.meta);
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

    setTheme(theme) {
      whenReady(() => {
        const settings = { ...state.data.settings, theme };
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

    add(entity, data) {
      whenReady(() => commit(entity, [FACTORIES[entity](data)]));
    },

    update(entity, id, updates) {
      whenReady(() => {
        const item = findItem(entity, id);
        if (item) commit(entity, [patchItem(item, updates)]);
      });
    },

    remove(entity, id) {
      whenReady(() => {
        const { viewMonth } = state;
        if (entity === 'variableExpenses') {
          commit('variableExpenses', [], [id]);
          return;
        }
        if (entity === 'fixedExpenses') {
          const item = findItem('fixedExpenses', id);
          if (item) commit('fixedExpenses', [closeFixedExpense(item, viewMonth)]);
          return;
        }
        if (entity === 'revenues') {
          const item = findItem('revenues', id);
          if (item) commit('revenues', [closeRevenue(item, viewMonth)]);
          return;
        }
        const item = findItem('installments', id);
        if (item) commit('installments', [closeInstallment(item, viewMonth)]);
        const payments = findMatchingOverrides(state.data.monthOverrides, {
          type: OVERRIDE_TYPES.INSTALLMENT_PAYMENT,
          itemId: id,
        });
        if (payments.length > 0) {
          commit(
            'monthOverrides',
            [],
            payments.map((override) => override.id)
          );
        }
      });
    },

    discard(entity, id) {
      whenReady(() => {
        if (findItem(entity, id)) commit(entity, [], [id]);
      });
    },

    restore(entity, item) {
      whenReady(() => commit(entity, [{ ...item, deletedAt: null }]));
    },

    upsertMonthOverride(params) {
      whenReady(() => {
        const override = buildOverride(state.data.monthOverrides, params, () =>
          createFinanceId('ovr')
        );
        commit('monthOverrides', [override]);
      });
    },

    clearMonthOverride(identity) {
      whenReady(() => {
        const matches = findMatchingOverrides(state.data.monthOverrides, identity);
        if (matches.length > 0) {
          commit(
            'monthOverrides',
            [],
            matches.map((override) => override.id)
          );
        }
      });
    },

    async importBackup(data) {
      const snapshot = toSnapshot(data, now().toISOString());
      queue.cancel();
      await queue.run(() => repo.replaceAll(snapshot));
      // Escritas agendadas durante o import são de dados anteriores a ele: descarta.
      queue.cancel();
      set({ status: 'ready', data: { ...snapshot, cards: sortCards(snapshot.cards) } });
    },

    async reset() {
      queue.cancel();
      await queue.run(() => repo.clearAll());
      queue.cancel();
      const empty = emptyFinanceData();
      const data = { ...empty, meta: { ...empty.meta, lastResetAt: now() } };
      set({ status: 'ready', data });
      queue.putMeta(data.meta);
    },

    flush() {
      return queue.flush();
    },
  };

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
