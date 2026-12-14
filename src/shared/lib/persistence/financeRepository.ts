import type { FinanceState } from '../../domain/types';

export interface IFinanceRepository {
  loadState(): Promise<FinanceState>;
  /** Grava o estado de forma incremental (upsert + remoção do que sumiu). */
  saveState(state: FinanceState | null): Promise<void>;
  /** Substitui tudo numa única transação (clear + bulkPut): usado pelo import. */
  replaceAll(state: FinanceState): Promise<void>;
  /** Esvazia todas as tabelas numa transação, mantendo o banco e o schema. */
  clearAll(): Promise<void>;
  /** Alias de `clearAll`. */
  reset(): Promise<void>;
}
