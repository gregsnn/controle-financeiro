import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../domain/constants';
import type { Installment, MonthOverride } from '../domain/types';
import { createFinanceId, idCreatedAt } from '../lib/ids';
import { addMonths, monthDiff, toMonthKey } from '../lib/dates';
import { lastClosedBillMonth } from '../selectors/cardCycle';
import type { CrudEntity, FinanceStore } from './financeStore';
import { useFinanceStore } from './hooks';
import { fromCents, toCents } from '../lib/money';

/** Entidades de compromisso que podem ser encerradas ou excluídas com "Desfazer". */
export type CommitmentEntity = Exclude<CrudEntity, 'variableExpenses'>;

export interface UndoableRemoval {
  /** Encerra no mês anterior ao visto; devolve a função que desfaz. */
  close: (entity: CommitmentEntity, id: string) => () => void;
  /** Exclui de todos os meses (cadastro feito por engano); devolve a função que desfaz. */
  erase: (entity: CommitmentEntity, id: string) => () => void;
  /**
   * Quita um parcelamento (DADOS-16): lança as parcelas que ainda não estão numa fatura
   * fechada como um gasto de hoje no cartão e encerra o parcelamento na última fatura
   * fechada. Devolve a função que desfaz, ou `null` se não há o que antecipar.
   */
  settle: (id: string, expenseName: (count: number) => string) => (() => void) | null;
}

export interface SettlePlan {
  /** Último mês que fica no parcelamento (o da última fatura já fechada). */
  closedAt: string;
  /** Parcelas antecipadas. */
  count: number;
  /** Valor antecipado, em reais. */
  amount: number;
}

/** O que "Quitar" antecipa: as parcelas depois da última fatura fechada do cartão. */
export function planInstallmentSettle(
  item: Installment,
  card: Parameters<typeof lastClosedBillMonth>[0] | undefined,
  today: string
): SettlePlan | null {
  const keep = card ? lastClosedBillMonth(card, today) : addMonths(today.slice(0, 7), -1);
  const current = Number(item.currentInstallment || 1);
  const total = Number(item.totalInstallments || 1);
  const atKeep = current + monthDiff(item.startMonth, keep);
  const through = Math.min(total, Math.max(current - 1, atKeep));
  const ended = item.closedAt ? current + monthDiff(item.startMonth, item.closedAt) : total;
  const count = Math.min(total, ended) - through;
  if (count <= 0) return null;
  const amount = fromCents(count * toCents(item.installmentValue));
  return {
    closedAt: keep < item.startMonth ? addMonths(item.startMonth, -1) : keep,
    count,
    amount,
  };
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
    settle(id, expenseName) {
      const { data, today } = store.getState();
      const item = data.installments.find((entry) => entry.id === id);
      if (!item) return null;
      const card = data.cards.find((entry) => entry.id === item.card);
      const plan = planInstallmentSettle(item, card, today);
      if (!plan) return null;
      const undoInstallment = snapshot('installments', id);
      const expenseId = createFinanceId('var');
      store.actions.update('installments', id, { closedAt: plan.closedAt });
      data.monthOverrides
        .filter(
          (override) =>
            override.itemId === id &&
            !override.deletedAt &&
            override.type === OVERRIDE_TYPES.INSTALLMENT_PAYMENT &&
            override.monthKey > plan.closedAt
        )
        .forEach((override) =>
          store.actions.clearMonthOverride({
            type: override.type,
            itemId: id,
            monthKey: override.monthKey,
          })
        );
      store.actions.add('variableExpenses', {
        id: expenseId,
        name: expenseName(plan.count),
        amount: plan.amount,
        date: today,
        monthKey: today.slice(0, 7),
        category: item.category || 'outro',
        paymentMethod: 'cartao',
        card: item.card,
        paid: false,
        notes: '',
      });
      return () => {
        undoInstallment();
        store.actions.remove('variableExpenses', expenseId);
      };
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
