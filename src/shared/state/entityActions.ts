import { OVERRIDE_TYPES } from '../domain/constants';
import {
  buildOverride,
  closeFixedExpense,
  closeInstallment,
  closeRevenue,
  findMatchingOverrides,
  patchItem,
} from '../domain/reducers';
import type { EntityName, FinanceEntities } from '../domain/types';
import { createFinanceId } from '../lib/ids';
import { lastClosedBillMonth } from '../selectors/cardCycle';
import type { FinanceActions, StoreState } from './financeStore';
import { FACTORIES, type CrudEntity, type EntityLists } from './storeData';

export interface EntityActionsContext {
  getState: () => StoreState;
  whenReady: (op: () => void) => void;
  commit: <K extends EntityName>(
    entity: K,
    upserts: FinanceEntities[K][],
    deletedIds?: string[]
  ) => void;
}

type EntityActionNames =
  | 'add'
  | 'update'
  | 'remove'
  | 'discard'
  | 'restore'
  | 'upsertMonthOverride'
  | 'clearMonthOverride'
  | 'restoreOverrides';

/** CRUD das entidades e dos overrides do mês (sempre via `commit`, depois da hidratação). */
export function createEntityActions({
  getState,
  whenReady,
  commit,
}: EntityActionsContext): Pick<FinanceActions, EntityActionNames> {
  const findItem = <K extends CrudEntity>(entity: K, id: string) => {
    const lists: EntityLists = getState().data;
    return lists[entity].find((item) => item.id === id);
  };

  const commitDeletedOverrides = (ids: string[]) => {
    if (ids.length > 0) commit('monthOverrides', [], ids);
  };

  /**
   * Parcela: encerra e apaga só os pagamentos de meses em que ela deixou de aparecer. A
   * parcela que já está numa fatura fechada fica nela (DADOS-16).
   */
  const removeInstallment = (id: string) => {
    const item = findItem('installments', id);
    if (!item) return;
    const { viewMonth, today, data } = getState();
    const card = data.cards.find((entry) => entry.id === item.card);
    const keepThrough = card ? lastClosedBillMonth(card, today) : null;
    const closed = closeInstallment(item, viewMonth, keepThrough);
    commit('installments', [closed]);
    const lastMonth = closed.closedAt;
    const payments = findMatchingOverrides(getState().data.monthOverrides, {
      type: OVERRIDE_TYPES.INSTALLMENT_PAYMENT,
      itemId: id,
    });
    commitDeletedOverrides(
      payments
        .filter((override) => lastMonth !== null && override.monthKey > lastMonth)
        .map((override) => override.id)
    );
  };

  return {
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
        const { viewMonth } = getState();
        if (entity === 'variableExpenses') {
          commit('variableExpenses', [], [id]);
        } else if (entity === 'fixedExpenses') {
          const item = findItem('fixedExpenses', id);
          if (item) commit('fixedExpenses', [closeFixedExpense(item, viewMonth)]);
        } else if (entity === 'revenues') {
          const item = findItem('revenues', id);
          if (item) commit('revenues', [closeRevenue(item, viewMonth)]);
        } else {
          removeInstallment(id);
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
        const override = buildOverride(getState().data.monthOverrides, params, () =>
          createFinanceId('ovr')
        );
        commit('monthOverrides', [override]);
      });
    },

    restoreOverrides(items) {
      whenReady(() => {
        if (items.length > 0) {
          commit(
            'monthOverrides',
            items.map((item) => ({ ...item, deletedAt: null }))
          );
        }
      });
    },

    clearMonthOverride(identity) {
      whenReady(() => {
        const matches = findMatchingOverrides(getState().data.monthOverrides, identity);
        commitDeletedOverrides(matches.map((override) => override.id));
      });
    },
  };
}
