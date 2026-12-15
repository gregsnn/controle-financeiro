import { useMemo } from 'react';
import type { MonthOverride } from '../domain/types';
import { idCreatedAt } from '../lib/ids';
import { toMonthKey } from '../lib/dates';
import type { CrudEntity, FinanceStore } from './financeStore';
import { useFinanceStore } from './hooks';

/** Entidades de compromisso que podem ser encerradas ou excluídas com "Desfazer". */
export type CommitmentEntity = Exclude<CrudEntity, 'variableExpenses'>;

export interface UndoableRemoval {
  /** Encerra no mês anterior ao visto; devolve a função que desfaz. */
  close: (entity: CommitmentEntity, id: string) => () => void;
  /** Exclui de todos os meses (cadastro feito por engano); devolve a função que desfaz. */
  erase: (entity: CommitmentEntity, id: string) => () => void;
}

/**
 * DADOS-18: encerrar fixa, parcela ou receita (e excluir um cadastro errado) tem
 * "Desfazer": guarda o registro e os ajustes do mês dele antes de mexer.
 */
export function createUndoableRemoval(store: FinanceStore): UndoableRemoval {
  const snapshot = (entity: CommitmentEntity, id: string) => {
    const { data } = store.getState();
    const item = data[entity].find((entry) => entry.id === id);
    const overrides: MonthOverride[] = data.monthOverrides.filter(
      (override) => override.itemId === id && !override.deletedAt
    );
    return () => {
      if (item) store.actions.restore(entity, item);
      store.actions.restoreOverrides(overrides);
    };
  };

  return {
    close(entity, id) {
      const undo = snapshot(entity, id);
      store.actions.remove(entity, id);
      return undo;
    },
    erase(entity, id) {
      const undo = snapshot(entity, id);
      store
        .getState()
        .data.monthOverrides.filter((override) => override.itemId === id && !override.deletedAt)
        .forEach((override) =>
          store.actions.clearMonthOverride({
            type: override.type,
            itemId: override.itemId,
            monthKey: override.monthKey,
          })
        );
      store.actions.discard(entity, id);
      return undo;
    },
  };
}

export function useUndoableRemoval(): UndoableRemoval {
  const store = useFinanceStore();
  return useMemo(() => createUndoableRemoval(store), [store]);
}

/**
 * Um compromisso pode ser excluído de vez (não só encerrado) quando foi cadastrado neste
 * mês ou começa neste mês ou depois: é o caso do cadastro feito por engano.
 */
export function canEraseCommitment(
  item: { id: string; startMonth?: string | null },
  today: string
): boolean {
  const currentMonth = today.slice(0, 7);
  if (item.startMonth && item.startMonth >= currentMonth) return true;
  const created = idCreatedAt(item.id);
  return created !== null && toMonthKey(created) >= currentMonth;
}
