import { createFinanceId } from '../lib/ids';
import { toMonthKey } from '../lib/dates';
import { DEFAULT_CARD_ID } from './constants';
import type { FixedExpense, Installment, Revenue, Settings, VariableExpense } from './types';

type RawRecord = Record<string, unknown>;

const isString = (value: unknown): value is string => typeof value === 'string';
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function nonEmptyString(value: unknown): string | null {
  return isString(value) && value.trim() !== '' ? value : null;
}

function stringOr(value: unknown, fallback: string): string {
  return isString(value) ? value : fallback;
}

function nullableString(value: unknown): string | null {
  return nonEmptyString(value);
}

/** Número finito (aceita texto numérico de backups antigos) ou o fallback. */
function numberOr<F extends number | null>(value: unknown, fallback: F): number | F {
  if (isFiniteNumber(value)) return value;
  if (isString(value) && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function optionalBoolean(value: unknown): { value?: boolean } {
  return typeof value === 'boolean' ? { value } : {};
}

function normalizeCardId(card: unknown): string {
  return nonEmptyString(card) ?? DEFAULT_CARD_ID;
}

/** Campos de sincronização: preservados quando válidos, para não perder versão nem exclusão. */
function syncFields(item: RawRecord): { updatedAt?: string; deletedAt?: string | null } {
  const fields: { updatedAt?: string; deletedAt?: string | null } = {};
  if (isString(item.updatedAt)) fields.updatedAt = item.updatedAt;
  if (isString(item.deletedAt) || item.deletedAt === null) fields.deletedAt = item.deletedAt;
  return fields;
}

/**
 * Meios de pagamento desconhecidos (ex.: "VR") são preservados; o default só
 * vale quando o campo está ausente ou vazio.
 */
export function normalizeFixedExpense(item: RawRecord): FixedExpense {
  const paymentMethod = nonEmptyString(item.paymentMethod) ?? 'boleto';
  const recurring = optionalBoolean(item.recurring).value;
  return {
    ...item,
    id: stringOr(item.id, ''),
    name: stringOr(item.name, ''),
    amount: numberOr(item.amount, 0),
    dueDay: numberOr(item.dueDay, null),
    category: nonEmptyString(item.category) ?? 'outro',
    paymentMethod,
    card: paymentMethod === 'cartao' ? normalizeCardId(item.card) : null,
    active: item.active !== false,
    startMonth: stringOr(item.startMonth, ''),
    endMonth: nullableString(item.endMonth),
    notes: stringOr(item.notes, ''),
    ...(recurring === undefined ? {} : { recurring }),
    ...syncFields(item),
  };
}

export function normalizeInstallment(item: RawRecord): Installment {
  const raw = item.card;
  const card = isFiniteNumber(raw) ? String(raw) : isString(raw) ? raw.trim() : '';
  return {
    ...item,
    id: stringOr(item.id, ''),
    name: stringOr(item.name, ''),
    totalInstallments: numberOr(item.totalInstallments, 1),
    currentInstallment: numberOr(item.currentInstallment, 1),
    installmentValue: numberOr(item.installmentValue, 0),
    card: card !== '' ? card : DEFAULT_CARD_ID,
    category: nonEmptyString(item.category) ?? 'outro',
    startMonth: stringOr(item.startMonth, ''),
    active: item.active !== false,
    closedAt: nullableString(item.closedAt),
    ...syncFields(item),
  };
}

export function normalizeRevenue(item: RawRecord): Revenue {
  const rest = { ...item };
  delete rest.category;
  const amount = numberOr(item.amount, null);
  const recurring = optionalBoolean(item.recurring).value;
  return {
    ...rest,
    id: nonEmptyString(item.id) ?? createFinanceId('rev'),
    name: stringOr(item.name, ''),
    baseAmount: numberOr(item.baseAmount, amount ?? 0),
    active: item.active !== false,
    startMonth: stringOr(item.startMonth, ''),
    paymentDay: numberOr(item.paymentDay, null),
    recurring: recurring ?? true,
    endMonth: nullableString(item.endMonth),
    notes: stringOr(item.notes, ''),
    ...syncFields(item),
  };
}

export function normalizeVariableExpense(item: RawRecord): VariableExpense {
  const paymentMethod = nonEmptyString(item.paymentMethod) ?? 'pix';
  const date = stringOr(item.date, '');
  const monthKey = nonEmptyString(item.monthKey) ?? (date.slice(0, 7) || toMonthKey());
  const isCard = paymentMethod === 'cartao';

  return {
    id: nonEmptyString(item.id) ?? createFinanceId('var'),
    name: stringOr(item.name, ''),
    amount: numberOr(item.amount, 0),
    date: date || `${monthKey}-01`,
    monthKey,
    category: nonEmptyString(item.category) ?? 'outro',
    paymentMethod,
    card: isCard ? normalizeCardId(item.card) : null,
    paid: item.paid === undefined ? !isCard : item.paid === true,
    notes: stringOr(item.notes, ''),
    ...syncFields(item),
  };
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Lê as preferências guardadas (repositório ou backup), aceitando formatos antigos. */
export function readSettingsExtras(raw: unknown): Pick<Settings, 'lastBackupAt'> {
  const value =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>).lastBackupAt : undefined;
  return typeof value === 'string' && DAY_KEY.test(value) ? { lastBackupAt: value } : {};
}
