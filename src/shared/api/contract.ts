import { z } from 'zod';

/**
 * Contrato da API v1 (fonte única). O servidor valida com estes esquemas; o app importa só
 * os tipos (`import type`), então o zod não entra no bundle do navegador.
 * Dinheiro sempre em centavos inteiros; mês `YYYY-MM`; dia `YYYY-MM-DD`; instantes em ISO.
 */
const id = z.string().min(1).max(64);
const text = (max: number) => z.string().max(max);
const cents = z.number().int().min(0).max(100_000_000_000);
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'mês no formato AAAA-MM');
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'data no formato AAAA-MM-DD')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, 'data inexistente');
const dayOfMonth = z.number().int().min(1).max(31);
/** Na escrita, `deletedAt` preenchido = excluído (o servidor grava o próprio instante). */
const deletedAt = z.string().max(40).nullable();

export const cardInput = z.strictObject({
  id,
  name: z.string().min(1).max(80),
  color: text(32).nullable(),
  dueDay: dayOfMonth.nullable(),
  closingDay: dayOfMonth.nullable(),
  createdOn: day.nullable(),
  sortOrder: z.number().int().min(0).max(10_000),
  deletedAt,
});

export const fixedExpenseInput = z.strictObject({
  id,
  name: text(120),
  amountCents: cents,
  dueDay: dayOfMonth.nullable(),
  category: z.string().min(1).max(40),
  paymentMethod: z.string().min(1).max(40),
  cardId: id.nullable(),
  active: z.boolean(),
  startMonth: monthKey,
  endMonth: monthKey.nullable(),
  notes: text(1000),
  recurring: z.boolean().nullable(),
  deletedAt,
});

export const variableExpenseInput = z.strictObject({
  id,
  name: text(120),
  amountCents: cents,
  date: day,
  monthKey,
  category: z.string().min(1).max(40),
  paymentMethod: z.string().min(1).max(40),
  cardId: id.nullable(),
  paid: z.boolean(),
  notes: text(1000),
  deletedAt,
});

export const installmentInput = z.strictObject({
  id,
  name: text(120),
  totalInstallments: z.number().int().min(1).max(420),
  currentInstallment: z.number().int().min(1).max(420),
  installmentValueCents: cents,
  cardId: id,
  category: z.string().min(1).max(40),
  startMonth: monthKey,
  active: z.boolean(),
  closedAt: monthKey.nullable(),
  deletedAt,
});

export const revenueInput = z.strictObject({
  id,
  name: text(120),
  baseAmountCents: cents,
  active: z.boolean(),
  startMonth: monthKey,
  paymentDay: dayOfMonth.nullable(),
  recurring: z.boolean(),
  endMonth: monthKey.nullable(),
  notes: text(1000),
  deletedAt,
});

export const OVERRIDE_TYPE_VALUES = [
  'fixedExpense',
  'fixedExpensePayment',
  'revenue',
  'revenueAmount',
  'revenuePayment',
  'installmentPayment',
  'cardBillAmount',
  'cardBillPayment',
] as const;

export const monthOverrideInput = z.strictObject({
  id,
  type: z.enum(OVERRIDE_TYPE_VALUES),
  itemId: id,
  monthKey,
  amountCents: cents.nullable(),
  name: text(120).nullable(),
  hidden: z.boolean().nullable(),
  paid: z.boolean().nullable(),
  deletedAt,
});

export const settingsInput = z.strictObject({
  theme: z.enum(['light', 'dark']),
  lastBackupAt: day.nullable(),
});

export const ENTITY_INPUTS = {
  cards: cardInput,
  fixedExpenses: fixedExpenseInput,
  variableExpenses: variableExpenseInput,
  installments: installmentInput,
  revenues: revenueInput,
  monthOverrides: monthOverrideInput,
} as const;

export type ApiEntityName = keyof typeof ENTITY_INPUTS;
export const API_ENTITY_NAMES = Object.keys(ENTITY_INPUTS) as ApiEntityName[];

/** Máximo de itens por PUT em lote. */
export const MAX_BATCH = 500;

export const batchInput = <T extends z.ZodType>(item: T) =>
  z.strictObject({ items: z.array(item).min(1).max(MAX_BATCH) });

export const importInput = z.strictObject({
  cards: z.array(cardInput).max(5_000),
  fixedExpenses: z.array(fixedExpenseInput).max(5_000),
  variableExpenses: z.array(variableExpenseInput).max(50_000),
  installments: z.array(installmentInput).max(5_000),
  revenues: z.array(revenueInput).max(5_000),
  monthOverrides: z.array(monthOverrideInput).max(50_000),
  settings: settingsInput,
});

type Input<K extends ApiEntityName> = z.infer<(typeof ENTITY_INPUTS)[K]>;
/** Como a API devolve cada entidade: o que foi enviado + instantes do servidor. */
export type ApiEntity<K extends ApiEntityName> = Omit<Input<K>, 'deletedAt'> & {
  updatedAt: string;
  deletedAt: string | null;
};
export type ApiEntityInput<K extends ApiEntityName> = Input<K>;
export type ApiSettings = z.infer<typeof settingsInput>;
export type ApiImport = z.infer<typeof importInput>;

export interface ApiMeta {
  schemaVersion: number;
  createdAt: string;
  lastResetAt: string | null;
}

export interface ApiUser {
  id: string;
  email: string;
}

/** GET /api/v1/data: tudo de uma vez ao abrir; com `since`, só o que mudou (com excluídos). */
export type ApiSnapshot = { [K in ApiEntityName]: ApiEntity<K>[] } & {
  settings: ApiSettings;
  meta: ApiMeta;
  /** Passe como `since` na próxima busca. */
  cursor: string;
};

export type ApiErrorCode =
  | 'invalid_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'payload_too_large'
  | 'rate_limited'
  | 'timeout'
  | 'unavailable'
  | 'internal';

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; details?: unknown; requestId?: string };
}
