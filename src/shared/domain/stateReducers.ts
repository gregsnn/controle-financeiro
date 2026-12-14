import { addMonths, parseMonthKey, toMonthKey } from '../lib/dates';
import { createFinanceId } from '../lib/ids';
import { softDeleteItem } from '../lib/utils';
import { OVERRIDE_TYPES } from './constants';
import {
  createDefaultFixedExpense,
  createDefaultInstallment,
  createDefaultRevenue,
  createDefaultVariableExpense,
} from './factories';
import { matchOverride } from './overrides/repository';
import type {
  CardBillItem,
  FinanceState,
  FixedExpense,
  Installment,
  MonthOverride,
  OverrideType,
  Revenue,
  VariableExpense,
} from './types';

export function changeMonth(state: FinanceState, step: number): FinanceState {
  // Aritmética por mês (sem setMonth): dia 31 + 1 mês não pula fevereiro.
  const next = parseMonthKey(addMonths(toMonthKey(new Date(state.currentDate)), step));
  return { ...state, currentDate: next };
}

export function setTheme(state: FinanceState, theme: 'default' | 'premium'): FinanceState {
  return { ...state, settings: { ...state.settings, theme } };
}

export function setCardBills(
  state: FinanceState,
  cardBills: FinanceState['settings']['cardBills']
): FinanceState {
  const normalizedCardBills = (cardBills || []).map((card) => {
    const normalized: CardBillItem = { id: card.id, name: card.name };
    if (card.color) normalized.color = card.color;
    if (card.dueDay !== undefined) normalized.dueDay = card.dueDay;
    if (card.closingDay !== undefined) normalized.closingDay = card.closingDay;
    return normalized;
  });

  return { ...state, settings: { ...state.settings, cardBills: normalizedCardBills } };
}

export function addFixedExpense(state: FinanceState, data: Partial<FixedExpense>): FinanceState {
  return {
    ...state,
    fixedExpenses: [...state.fixedExpenses, createDefaultFixedExpense(data)],
  };
}

export function addRevenue(state: FinanceState, data: Partial<Revenue>): FinanceState {
  return {
    ...state,
    revenues: [...state.revenues, createDefaultRevenue(data)],
  };
}

export function addVariableExpense(
  state: FinanceState,
  data: Partial<VariableExpense>
): FinanceState {
  return {
    ...state,
    variableExpenses: [...(state.variableExpenses || []), createDefaultVariableExpense(data)],
  };
}

export function addInstallment(state: FinanceState, data: Partial<Installment>): FinanceState {
  return {
    ...state,
    installments: [...state.installments, createDefaultInstallment(data)],
  };
}

export function updateVariableExpense(
  state: FinanceState,
  id: string,
  updates: Partial<VariableExpense>
): FinanceState {
  return {
    ...state,
    variableExpenses: (state.variableExpenses || []).map((item) =>
      item.id === id ? { ...item, ...updates } : item
    ),
  };
}

export function updateFixedExpense(
  state: FinanceState,
  id: string,
  updates: Partial<FixedExpense>
): FinanceState {
  return {
    ...state,
    fixedExpenses: state.fixedExpenses.map((item) =>
      item.id === id ? { ...item, ...updates } : item
    ),
  };
}

export function removeVariableExpense(state: FinanceState, id: string): FinanceState {
  return {
    ...state,
    variableExpenses: (state.variableExpenses || []).filter((item) => item.id !== id),
  };
}

export function removeFixedExpense(state: FinanceState, id: string): FinanceState {
  return {
    ...state,
    fixedExpenses: state.fixedExpenses.map((item) =>
      item.id === id ? softDeleteItem(item, state.currentDate, 'endMonth') : item
    ),
  };
}

export function updateRevenue(
  state: FinanceState,
  id: string,
  updates: Partial<Revenue>
): FinanceState {
  return {
    ...state,
    revenues: state.revenues.map((item) => (item.id === id ? { ...item, ...updates } : item)),
  };
}

export function removeRevenue(state: FinanceState, id: string): FinanceState {
  return {
    ...state,
    revenues: state.revenues.map((item) =>
      item.id === id ? softDeleteItem(item, state.currentDate, 'endMonth') : item
    ),
  };
}

export function updateInstallment(
  state: FinanceState,
  id: string,
  updates: Partial<Installment>
): FinanceState {
  return {
    ...state,
    installments: state.installments.map((item) =>
      item.id === id ? { ...item, ...updates } : item
    ),
  };
}

export function removeInstallment(state: FinanceState, id: string): FinanceState {
  return {
    ...state,
    installments: state.installments.map((item) =>
      item.id === id ? softDeleteItem(item, state.currentDate, 'closedAt') : item
    ),
    monthOverrides: state.monthOverrides.filter(
      (override) =>
        !matchOverride(override, { type: OVERRIDE_TYPES.INSTALLMENT_PAYMENT, itemId: id })
    ),
  };
}

export interface UpsertOverrideParams {
  type: OverrideType;
  itemId: string;
  monthKey: string;
  amount?: number;
  name?: string;
  hidden?: boolean;
  paid?: boolean;
}

type OverrideField = 'amount' | 'name' | 'hidden' | 'paid';

/** Campos que cada tipo de override pode gravar; o resto é descartado. */
export const OVERRIDE_FIELDS: Record<OverrideType, readonly OverrideField[]> = {
  fixedExpense: ['amount', 'name', 'hidden'],
  revenue: ['amount', 'name', 'hidden'],
  fixedExpensePayment: ['paid'],
  revenuePayment: ['paid'],
  installmentPayment: ['paid'],
  cardBillPayment: ['paid'],
  revenueAmount: ['amount'],
  cardBillAmount: ['amount'],
};

function pickOverrideFields(params: UpsertOverrideParams): Partial<MonthOverride> {
  const allowed = OVERRIDE_FIELDS[params.type] ?? [];
  const cleaned: Partial<MonthOverride> = {};
  if (allowed.includes('amount') && params.amount !== undefined) {
    cleaned.amount = Number(params.amount);
  }
  if (allowed.includes('name') && params.name !== undefined) cleaned.name = params.name;
  if (allowed.includes('hidden') && params.hidden !== undefined) cleaned.hidden = params.hidden;
  if (allowed.includes('paid') && typeof params.paid === 'boolean') cleaned.paid = params.paid;
  return cleaned;
}

export function upsertMonthOverride(
  state: FinanceState,
  params: UpsertOverrideParams
): FinanceState {
  const { type, itemId, monthKey: overrideMonthKey } = params;

  const idx = state.monthOverrides.findIndex((override) =>
    matchOverride(override, { type, itemId, monthKey: overrideMonthKey })
  );

  const cleaned = pickOverrideFields(params);

  if (idx === -1) {
    return {
      ...state,
      monthOverrides: [
        ...state.monthOverrides,
        {
          id: createFinanceId('ovr'),
          type,
          itemId,
          monthKey: overrideMonthKey,
          ...cleaned,
        },
      ],
    };
  }

  const nextOverrides = [...state.monthOverrides];
  nextOverrides[idx] = { ...nextOverrides[idx], ...cleaned };
  return { ...state, monthOverrides: nextOverrides };
}

export function clearMonthOverride(
  state: FinanceState,
  params: { type: OverrideType; itemId: string; monthKey: string }
): FinanceState {
  const { type, itemId, monthKey: overrideMonthKey } = params;
  return {
    ...state,
    monthOverrides: state.monthOverrides.filter(
      (override) => !matchOverride(override, { type, itemId, monthKey: overrideMonthKey })
    ),
  };
}
