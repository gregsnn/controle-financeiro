import { createFinanceId } from '../lib/ids';
import { toMonthKey } from '../lib/dates';
import { DEFAULT_CARD_ID } from './constants';
import type { FixedExpense, Installment, Revenue, VariableExpense } from './types';

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function normalizeCardId(card: unknown): string {
  return typeof card === 'string' && card.trim() !== '' ? card : DEFAULT_CARD_ID;
}

/**
 * Meios de pagamento desconhecidos (ex.: "VR") são preservados; o default só
 * vale quando o campo está ausente ou vazio.
 */
export function normalizeFixedExpense(item: Record<string, unknown>): FixedExpense {
  const paymentMethod = nonEmptyString(item?.paymentMethod);

  if (paymentMethod === 'cartao') {
    return {
      ...item,
      paymentMethod: 'cartao',
      card: normalizeCardId(item?.card),
    } as unknown as FixedExpense;
  }

  return {
    ...item,
    paymentMethod: paymentMethod ?? 'boleto',
    card: null,
  } as unknown as FixedExpense;
}

export function normalizeInstallment(item: Record<string, unknown>): Installment {
  const raw = item?.card;
  const trimmed =
    typeof raw === 'string'
      ? raw.trim()
      : typeof raw === 'number' && Number.isFinite(raw)
        ? String(raw)
        : '';
  const normalizedCard = trimmed !== '' ? trimmed : DEFAULT_CARD_ID;
  return { ...item, card: normalizedCard } as unknown as Installment;
}

export function normalizeRevenue(item: Record<string, unknown>): Revenue {
  const amount = item?.amount as number | undefined;
  const baseAmount = item?.baseAmount as number | undefined;
  const id = item?.id as string | undefined;

  const updates: Record<string, unknown> = {};
  const rest = { ...item };
  delete rest.category;

  if (amount !== undefined && baseAmount === undefined) {
    updates.baseAmount = amount;
  }

  if (!id || id.trim() === '') {
    updates.id = createFinanceId('rev');
  }

  if (item.recurring === undefined) {
    updates.recurring = true;
  }

  if (item.paymentDay === undefined) {
    updates.paymentDay = null;
  }

  if (Object.keys(updates).length > 0) {
    return { ...rest, ...updates } as unknown as Revenue;
  }

  return rest as unknown as Revenue;
}

export function normalizeVariableExpense(item: Record<string, unknown>): VariableExpense {
  const paymentMethod = nonEmptyString(item?.paymentMethod) ?? 'pix';
  const date = typeof item?.date === 'string' ? item.date : '';
  const monthKey =
    (typeof item?.monthKey === 'string' && item.monthKey ? item.monthKey : date.slice(0, 7)) ||
    toMonthKey();
  const isCard = paymentMethod === 'cartao';

  return {
    id: nonEmptyString(item?.id) ?? createFinanceId('var'),
    name: typeof item?.name === 'string' ? item.name : '',
    amount: Number(item?.amount || 0),
    date: date || `${monthKey}-01`,
    monthKey,
    category: nonEmptyString(item?.category) ?? 'outro',
    paymentMethod,
    card: isCard ? normalizeCardId(item?.card) : null,
    paid: item?.paid === undefined ? !isCard : item.paid === true,
    notes: typeof item?.notes === 'string' ? item.notes : '',
  };
}
