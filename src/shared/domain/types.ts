/**
 * Metadados de sincronização: toda entidade persistida tem `updatedAt` e exclusão lógica
 * (`deletedAt`). Opcionais no domínio; o store carimba antes de gravar.
 */
export interface SyncMeta {
  id: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type Synced<T extends { id: string }> = T & SyncMeta;

interface SyncFields {
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface FixedExpense extends SyncFields {
  id: string;
  name: string;
  amount: number;
  dueDay: number | null;
  category: string;
  paymentMethod: string;
  card?: string | null;
  active: boolean;
  startMonth: string;
  endMonth: string | null;
  notes: string;
  recurring?: boolean;
}

export interface Installment extends SyncFields {
  id: string;
  name: string;
  totalInstallments: number;
  currentInstallment: number;
  installmentValue: number;
  card: string;
  category: string;
  startMonth: string;
  active: boolean;
  closedAt: string | null;
}

export interface InstallmentItem {
  id: string;
  name: string;
  installmentValue: number;
  totalInstallments: number;
  startMonth: string;
  card: string;
  currentInstallment: number;
}

export interface Revenue extends SyncFields {
  id: string;
  name: string;
  baseAmount: number;
  active: boolean;
  startMonth: string;
  paymentDay?: number | null;
  recurring?: boolean;
  endMonth: string | null;
  notes: string;
}

export interface VariableExpense extends SyncFields {
  id: string;
  name: string;
  amount: number;
  date: string;
  monthKey: string;
  category: string;
  paymentMethod: string;
  card?: string | null;
  paid: boolean;
  notes: string;
}

export type OverrideType =
  | 'fixedExpense'
  | 'fixedExpensePayment'
  | 'revenue'
  | 'revenueAmount'
  | 'revenuePayment'
  | 'installmentPayment'
  | 'cardBillAmount'
  | 'cardBillPayment';

export interface MonthOverride extends SyncFields {
  id: string;
  type: OverrideType;
  itemId: string;
  monthKey: string;
  amount?: number;
  name?: string;
  hidden?: boolean;
  paid?: boolean;
}

export type Theme = 'light' | 'dark';

export interface Settings {
  theme: Theme;
  /**
   * Dia do último backup baixado (`YYYY-MM-DD`, USO-22). Opcional: dados e backups antigos
   * não têm, e o lembrete conta a partir do início do uso.
   */
  lastBackupAt?: string;
}

export interface Meta {
  schemaVersion: number;
  /** Instante ISO. */
  createdAt: string;
  /** Instante ISO do último "apagar tudo", ou `null`. */
  lastResetAt: string | null;
}

/** Cartão persistido na tabela `cards`; `order` guarda a posição escolhida pelo usuário. */
export interface Card extends CardBillItem, SyncFields {
  order?: number;
}

/** Dados do usuário: o que é persistido e exportado. */
export interface FinanceData {
  fixedExpenses: FixedExpense[];
  variableExpenses: VariableExpense[];
  installments: Installment[];
  revenues: Revenue[];
  monthOverrides: MonthOverride[];
  cards: Card[];
  settings: Settings;
  meta: Meta;
}

/** Entidades com tabela própria, por nome de coleção. */
export interface FinanceEntities {
  fixedExpenses: FixedExpense;
  variableExpenses: VariableExpense;
  installments: Installment;
  revenues: Revenue;
  monthOverrides: MonthOverride;
  cards: Card;
}

export type EntityName = keyof FinanceEntities;

export const ENTITY_NAMES: readonly EntityName[] = [
  'fixedExpenses',
  'variableExpenses',
  'installments',
  'revenues',
  'monthOverrides',
  'cards',
];

export interface MonthViewFixedExpense extends FixedExpense {
  paid: boolean;
}

export interface MonthViewInstallment extends Installment {
  paid: boolean;
}

export interface MonthViewVariableExpense extends VariableExpense {}

export interface MonthViewRevenue extends Revenue {
  /** Valor do mês (override de `revenueAmount` ou `baseAmount`). */
  amount: number;
  received: boolean;
  /** O dia já chegou (mês corrente) e o recebimento ainda não foi confirmado (DADOS-32). */
  toConfirm?: boolean;
}

export interface MonthView {
  fixedExpenses: MonthViewFixedExpense[];
  variableExpenses: MonthViewVariableExpense[];
  installments: MonthViewInstallment[];
  revenues: MonthViewRevenue[];
  totals: {
    despesasFixas: number;
    despesasVariaveis: number;
    receitas: number;
    installments: number;
    /** Agregados extras calculados por `buildMonthView`. */
    fixedExpensesPaid?: number;
    variableExpensesPaid?: number;
    installmentsPaid?: number;
    despesasPaid?: number;
    despesas?: number;
    saldo?: number;
  };
}

export type FinanceIdPrefix = 'fixed' | 'var' | 'rev' | 'inst' | 'ovr' | 'test';

export interface CardBillItem {
  id: string;
  name: string;
  color?: string;
  dueDay?: number | null;
  closingDay?: number | null;
  /**
   * Dia do cadastro (`YYYY-MM-DD`). Faturas que venceram antes dele não são cobradas
   * (já foram pagas no banco). Cartões antigos não têm.
   */
  createdOn?: string;
}
