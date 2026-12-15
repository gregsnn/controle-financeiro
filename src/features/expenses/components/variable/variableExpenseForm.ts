import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '../../../../shared/domain/constants';
import type { CardBillItem, VariableExpense } from '../../../../shared/domain/types';
import { toLocalDate, toMonthKey } from '../../../../shared/lib/dates';
import { parseMoneyInput } from '../../../../shared/lib/format/moneyInput';

export type VariableExpensePayload = {
  name: string;
  amount: number;
  date: string;
  monthKey: string;
  category: string;
  paymentMethod: string;
  card: string | null;
  paid: boolean;
  notes: string;
};

export type VariableExpenseFormState = {
  name: string;
  amount: string;
  date: string;
  category: string;
  paymentMethod: string;
  card: string;
  /** Legado: o pago do gasto vem da forma de pagamento (DADOS-39), não de um campo. */
  paid?: string;
  /** A pessoa escolheu a categoria: o nome para de sugerir outra. */
  categoryChosen?: boolean;
  /** Não aparece no formulário, mas é preservada ao editar (ex.: notas do cupom lido). */
  notes: string;
};

type VariableExpensePreferences = {
  category?: string;
  paymentMethod?: string;
  card?: string;
};

const VARIABLE_EXPENSE_PREFERENCES_KEY = 'ledger.variableExpensePreferences.v1';

export function defaultDateForMonth(monthKey: string) {
  if (monthKey === toMonthKey()) return toLocalDate();
  return `${monthKey}-01`;
}

export function readVariableExpensePreferences(): VariableExpensePreferences {
  if (typeof window === 'undefined') return {};

  try {
    const raw = window.localStorage.getItem(VARIABLE_EXPENSE_PREFERENCES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as VariableExpensePreferences;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVariableExpensePreferences(payload: VariableExpensePayload) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(
      VARIABLE_EXPENSE_PREFERENCES_KEY,
      JSON.stringify({
        category: payload.category,
        paymentMethod: payload.paymentMethod,
        card: payload.card || '',
      })
    );
  } catch {
    // Preferência é best-effort; o lançamento nunca falha por causa dela.
  }
}

export function resolveDefaultCardId(
  cards: CardBillItem[],
  preferences: VariableExpensePreferences
) {
  if (preferences.card && cards.some((card) => card.id === preferences.card)) {
    return preferences.card;
  }
  return cards[0]?.id || '';
}

function resolveDefaultPaymentMethod(
  defaultCardId: string,
  preferences: VariableExpensePreferences
) {
  const preferred = preferences.paymentMethod;
  if (
    preferred &&
    (PAYMENT_METHODS as readonly string[]).includes(preferred) &&
    (preferred !== 'cartao' || defaultCardId)
  ) {
    return preferred;
  }
  return defaultCardId ? 'cartao' : 'pix';
}

export function emptyVariableExpenseForm(
  monthKey: string,
  defaultCardId = '',
  preferences: VariableExpensePreferences = {}
): VariableExpenseFormState {
  const paymentMethod = resolveDefaultPaymentMethod(defaultCardId, preferences);
  return {
    name: '',
    amount: '',
    date: defaultDateForMonth(monthKey),
    category: preferences.category || 'outro',
    paymentMethod,
    card: defaultCardId,
    notes: '',
  };
}

export function variableExpenseToForm(item: VariableExpense): VariableExpenseFormState {
  return {
    name: item.name || '',
    amount: Number(item.amount || 0)
      .toFixed(2)
      .replace('.', ','),
    date: item.date || `${item.monthKey}-01`,
    category: item.category || 'outro',
    paymentMethod: item.paymentMethod === 'cartao' ? 'cartao' : item.paymentMethod || 'pix',
    card: item.card || '',
    categoryChosen: true,
    notes: item.notes || '',
  };
}

export function buildVariableExpensePayload(
  form: VariableExpenseFormState,
  monthKey: string
): VariableExpensePayload | null {
  const amount = parseMoneyInput(form.amount, { allowZero: false });
  if (amount === null) return null;
  const date = form.date || defaultDateForMonth(monthKey);
  const paymentMethod = form.paymentMethod === 'cartao' ? 'cartao' : form.paymentMethod || 'pix';

  return {
    name: form.name.trim(),
    amount,
    date,
    monthKey: date.slice(0, 7) || monthKey,
    category: form.category || 'outro',
    paymentMethod,
    card: paymentMethod === 'cartao' ? form.card || null : null,
    // DADOS-39: o "pago" do gasto não é um campo. Cartão é pago com a fatura; o resto já saiu.
    paid: paymentMethod !== 'cartao',
    notes: form.notes,
  };
}

/** Rótulo do pagamento na lista: nome do cartão ou meio conhecido (desconhecido → Boleto). */
export function variablePaymentLabel(item: VariableExpense, cardLabelMap: Record<string, string>) {
  if (item.paymentMethod === 'cartao') return cardLabelMap[item.card || ''] || 'Cartão';
  if (
    item.paymentMethod === 'pix' ||
    item.paymentMethod === 'debito' ||
    item.paymentMethod === 'dinheiro' ||
    item.paymentMethod === 'vale'
  ) {
    return PAYMENT_METHOD_LABELS[item.paymentMethod];
  }
  return PAYMENT_METHOD_LABELS.boleto;
}

export function formatExpenseDate(date: string | undefined, fallback: string) {
  return date ? date.split('-').reverse().join('/') : fallback;
}

/**
 * Faixa de datas aceita para um gasto (DADOS-40): até 10 anos para trás e até 1 ano à
 * frente de hoje. Um ano digitado errado (2099) gravava o gasto longe, sem aviso.
 */
export function variableDateRange(today: string): { min: string; max: string } {
  const year = Number(today.slice(0, 4));
  const rest = today.slice(4);
  const max = rest === '-02-29' ? `${year + 1}-02-28` : `${year + 1}${rest}`;
  return { min: `${year - 10}-01-01`, max };
}

export function isDateInRange(date: string, today: string): boolean {
  if (!date) return true;
  const { min, max } = variableDateRange(today);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= min && date <= max;
}
