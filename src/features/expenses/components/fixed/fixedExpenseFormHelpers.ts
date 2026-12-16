import { ALLOWED_PAYMENT_METHODS, DEFAULT_CARD_ID } from '../../../../shared/domain/constants';
import type { CardBillItem, FixedExpense } from '../../../../shared/domain/types';
import { parseMoneyInput } from '../../../../shared/lib/format/moneyInput';
import { resolvePaymentMethod } from '../../../../shared/lib/utils';
import { createFormHelpers } from '../../../../shared/ui/crud/createFormHelpers';
import type { FixedExpenseFormState } from './FixedExpenseForm';

type FixedExpensePayload = {
  name: string;
  amount: number;
  dueDay: number | null;
  startMonth: string;
  paymentMethod: string;
  card: string | null;
  category: string;
};

/** Dia de vencimento entre 1 e 31; fora disso a fixa sumiria da fatura do cartão. */
function toDueDay(value: string): number | null {
  if (!value) return null;
  const day = Math.round(Number(value));
  return Number.isFinite(day) ? Math.min(31, Math.max(1, day)) : null;
}

function isSpecialPaymentMethod(value: string) {
  return ALLOWED_PAYMENT_METHODS.includes(value as (typeof ALLOWED_PAYMENT_METHODS)[number]);
}

const fixedExpenseFormHelpers = createFormHelpers<
  FixedExpenseFormState,
  FixedExpense,
  FixedExpensePayload,
  [currentMonthKey: string, defaultCardId?: string],
  [currentMonthKey: string],
  [cards: CardBillItem[]]
>({
  createEmptyForm: (currentMonthKey, defaultCardId = '') => ({
    name: '',
    amount: '',
    dueDay: '',
    startMonth: currentMonthKey,
    paymentMethod: defaultCardId || 'boleto',
    card: defaultCardId,
    category: 'outro',
  }),
  createEditForm: (item, currentMonthKey) => ({
    name: item.name || '',
    amount: item.amount.toFixed(2).replace('.', ','),
    dueDay: item.dueDay ? String(item.dueDay) : '',
    startMonth: item.startMonth || currentMonthKey,
    paymentMethod:
      item.paymentMethod === 'cartao' ? item.card || 'cartao' : resolvePaymentMethod(item),
    card: item.card || '',
    category: item.category || 'outro',
    editingId: item.id,
    scope: 'forward',
  }),
  buildPayload: (currentForm, cards) => {
    const amount = parseMoneyInput(currentForm.amount, { allowZero: false });
    if (amount === null) return null;

    const selectedCard = cards.find((card) => card.id === currentForm.paymentMethod);
    const legacyCard = !isSpecialPaymentMethod(currentForm.paymentMethod)
      ? currentForm.paymentMethod
      : null;

    return {
      name: currentForm.name,
      amount,
      dueDay: toDueDay(currentForm.dueDay),
      startMonth: currentForm.startMonth,
      paymentMethod: selectedCard || legacyCard ? 'cartao' : currentForm.paymentMethod,
      card: selectedCard
        ? selectedCard.id
        : legacyCard
          ? legacyCard
          : currentForm.paymentMethod === 'cartao'
            ? currentForm.card || cards[0]?.id || DEFAULT_CARD_ID
            : null,
      category: currentForm.category,
    };
  },
});

export const createFixedExpenseEmptyForm = fixedExpenseFormHelpers.createEmptyForm;
export const createFixedExpenseEditForm = fixedExpenseFormHelpers.createEditForm;
export const buildFixedExpensePayload = fixedExpenseFormHelpers.buildPayload;
