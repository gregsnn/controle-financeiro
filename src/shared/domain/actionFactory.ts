import type { Dispatch, SetStateAction } from 'react';
import type { IFinanceRepository } from '../lib/persistence/financeRepository';
import { emptyFinanceState } from '../lib/persistence/schema';
import { financeRepository } from '../lib/persistence/storage';
import { persistQueue, type PersistQueue } from '../state/persistQueue';
import {
  addFixedExpense as addFixedExpenseReducer,
  addInstallment as addInstallmentReducer,
  addRevenue as addRevenueReducer,
  addVariableExpense as addVariableExpenseReducer,
  changeMonth as changeMonthReducer,
  clearMonthOverride as clearMonthOverrideReducer,
  removeFixedExpense as removeFixedExpenseReducer,
  removeInstallment as removeInstallmentReducer,
  removeRevenue as removeRevenueReducer,
  removeVariableExpense as removeVariableExpenseReducer,
  setCardBills as setCardBillsReducer,
  setTheme as setThemeReducer,
  updateFixedExpense as updateFixedExpenseReducer,
  updateInstallment as updateInstallmentReducer,
  updateRevenue as updateRevenueReducer,
  updateVariableExpense as updateVariableExpenseReducer,
  upsertMonthOverride as upsertMonthOverrideReducer,
} from './stateReducers';
import type {
  FinanceState,
  FixedExpense,
  Installment,
  OverrideType,
  Revenue,
  VariableExpense,
} from './types';
import type { UpsertOverrideParams } from './stateReducers';

type SetStateFunc = Dispatch<SetStateAction<FinanceState | null>>;

function withState(
  state: FinanceState | null,
  reducer: (state: FinanceState) => FinanceState
): FinanceState | null {
  if (!state) return state;
  return reducer(state);
}

export interface ActionDeps {
  repository: Pick<IFinanceRepository, 'replaceAll' | 'clearAll'>;
  queue: Pick<PersistQueue<FinanceState>, 'cancel' | 'run'>;
  /** Marca um estado como já gravado, para o save debounced não regravá-lo. */
  markPersisted?: (state: FinanceState) => void;
}

const defaultDeps: ActionDeps = { repository: financeRepository, queue: persistQueue };

export function createActions(setState: SetStateFunc, deps: ActionDeps = defaultDeps) {
  const { repository, queue, markPersisted } = deps;
  return {
    changeMonth: (step: number) => {
      setState((prev) => withState(prev, (s) => changeMonthReducer(s, step)));
    },
    resetDatabase: async () => {
      queue.cancel();
      await queue.run(() => repository.clearAll());
      queue.cancel();
      const empty = emptyFinanceState();
      setState({ ...empty, meta: { ...empty.meta, lastResetAt: new Date() } });
    },
    /** Grava no repositório, espera terminar e só então troca o estado em memória. */
    importFinanceState: async (nextState: FinanceState) => {
      queue.cancel();
      await queue.run(() => repository.replaceAll(nextState));
      // Saves agendados durante a escrita são de dados anteriores ao import: descarta.
      queue.cancel();
      markPersisted?.(nextState);
      setState(nextState);
    },
    setTheme: (theme: 'default' | 'premium') =>
      setState((prev) => withState(prev, (s) => setThemeReducer(s, theme))),
    setCardBills: (cardBills: FinanceState['settings']['cardBills']) =>
      setState((prev) => withState(prev, (s) => setCardBillsReducer(s, cardBills))),
    addFixedExpense: (data: Partial<FixedExpense>) =>
      setState((prev) => withState(prev, (s) => addFixedExpenseReducer(s, data))),
    addRevenue: (data: Partial<Revenue>) =>
      setState((prev) => withState(prev, (s) => addRevenueReducer(s, data))),
    addVariableExpense: (data: Partial<VariableExpense>) =>
      setState((prev) => withState(prev, (s) => addVariableExpenseReducer(s, data))),
    addInstallment: (data: Partial<Installment>) =>
      setState((prev) => withState(prev, (s) => addInstallmentReducer(s, data))),
    updateFixedExpense: (id: string, updates: Partial<FixedExpense>) =>
      setState((prev) => withState(prev, (s) => updateFixedExpenseReducer(s, id, updates))),
    removeFixedExpense: (id: string) =>
      setState((prev) => withState(prev, (s) => removeFixedExpenseReducer(s, id))),
    updateRevenue: (id: string, updates: Partial<Revenue>) =>
      setState((prev) => withState(prev, (s) => updateRevenueReducer(s, id, updates))),
    updateVariableExpense: (id: string, updates: Partial<VariableExpense>) =>
      setState((prev) => withState(prev, (s) => updateVariableExpenseReducer(s, id, updates))),
    removeRevenue: (id: string) =>
      setState((prev) => withState(prev, (s) => removeRevenueReducer(s, id))),
    removeVariableExpense: (id: string) =>
      setState((prev) => withState(prev, (s) => removeVariableExpenseReducer(s, id))),
    updateInstallment: (id: string, updates: Partial<Installment>) =>
      setState((prev) => withState(prev, (s) => updateInstallmentReducer(s, id, updates))),
    removeInstallment: (id: string) =>
      setState((prev) => withState(prev, (s) => removeInstallmentReducer(s, id))),
    upsertMonthOverride: (params: UpsertOverrideParams) =>
      setState((prev) => withState(prev, (s) => upsertMonthOverrideReducer(s, params))),
    clearMonthOverride: (params: { type: OverrideType; itemId: string; monthKey: string }) =>
      setState((prev) => withState(prev, (s) => clearMonthOverrideReducer(s, params))),
  };
}
