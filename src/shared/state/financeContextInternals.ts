import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, type MutableRefObject } from 'react';
import {
  migrateLegacyCardBills,
  normalizeFixedExpense,
  normalizeInstallment,
  normalizeRevenue,
  normalizeVariableExpense,
} from '../domain/actions';
import type {
  FinanceState,
  FixedExpense,
  Installment,
  MonthView,
  Revenue,
  VariableExpense,
} from '../domain/types';
import { emptyFinanceState } from '../lib/persistence/schema';
import { financeRepository } from '../lib/persistence/storage';
import { monthKey } from '../lib/utils';
import { persistQueue, type PersistQueue } from './persistQueue';
import { buildMonthView } from '../selectors/buildMonth';

export const EMPTY_MONTH_VIEW: MonthView = {
  fixedExpenses: [],
  variableExpenses: [],
  installments: [],
  revenues: [],
  totals: { receitas: 0, despesasFixas: 0, despesasVariaveis: 0, installments: 0 },
};

export function useHydrateFinanceState(
  setState: Dispatch<SetStateAction<FinanceState | null>>,
  setIsReady: Dispatch<SetStateAction<boolean>>
) {
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const loadedRaw = await financeRepository.loadState();
        const loaded = migrateLegacyCardBills(loadedRaw as unknown as Record<string, unknown>);
        if (!cancelled) {
          setState((prev) => {
            const base = prev || emptyFinanceState();
            const loadedState = loaded as unknown as FinanceState;
            const loadedSettings = loadedState.settings || {};
            return {
              ...base,
              ...loadedState,
              fixedExpenses: (loadedState.fixedExpenses || []).map((item: FixedExpense) =>
                normalizeFixedExpense(item as unknown as Record<string, unknown>)
              ),
              variableExpenses: (loadedState.variableExpenses || []).map((item: VariableExpense) =>
                normalizeVariableExpense(item as unknown as Record<string, unknown>)
              ),
              installments: (loadedState.installments || []).map((item: Installment) =>
                normalizeInstallment(item as unknown as Record<string, unknown>)
              ),
              revenues: (loadedState.revenues || []).map((item: Revenue) =>
                normalizeRevenue(item as unknown as Record<string, unknown>)
              ),
              settings: {
                ...base.settings,
                ...loadedSettings,
                cardBills: loadedSettings.cardBills || [],
              },
            };
          });
        }
      } finally {
        if (!cancelled) setIsReady(true);
      }
    }

    hydrate();

    return () => {
      cancelled = true;
    };
  }, [setIsReady, setState]);
}

export function usePersistFinanceState(
  state: FinanceState | null,
  isReady: boolean,
  lastPersistedRef: MutableRefObject<FinanceState | null>,
  queue: PersistQueue<FinanceState> = persistQueue
) {
  // Agenda (debounce) a gravação a cada mudança; a fila serializa as escritas.
  useEffect(() => {
    if (!isReady || !state) return;
    if (state === lastPersistedRef.current) return;
    queue.schedule(state);
  }, [isReady, lastPersistedRef, queue, state]);

  // Ao esconder ou sair da página, grava o que estiver pendente.
  useEffect(() => {
    const flush = () => {
      queue.flush().catch((error: unknown) => {
        console.warn('Failed to flush finance state:', error);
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
      flush();
    };
  }, [queue]);
}

export function useThemeSync(theme: FinanceState['settings']['theme'] | undefined) {
  useEffect(() => {
    if (theme) {
      document.body.dataset.theme = theme;
    }
  }, [theme]);
}

export function useDerivedFinanceState(state: FinanceState | null) {
  // Memoize just the data needed for monthView to prevent rebuilds
  // when unrelated state properties change (e.g., settings, meta)
  const monthViewData = useMemo(() => {
    if (!state) {
      return {
        fixedExpenses: [],
        variableExpenses: [],
        installments: [],
        revenues: [],
        monthOverrides: [],
        currentDate: new Date(),
      };
    }
    return {
      fixedExpenses: state.fixedExpenses,
      variableExpenses: state.variableExpenses || [],
      installments: state.installments,
      revenues: state.revenues,
      monthOverrides: state.monthOverrides,
      currentDate: state.currentDate,
    };
  }, [state]);

  // Now monthView only rebuilds when the data actually changes
  const monthView = useMemo(() => {
    if (!monthViewData) return EMPTY_MONTH_VIEW;
    return buildMonthView(monthViewData, monthViewData.currentDate);
  }, [monthViewData]);

  const currentKey = monthKey(monthViewData?.currentDate || new Date());

  return { monthView, currentKey };
}
