import { DEFAULT_CARD_ID, OVERRIDE_TYPES, isPaymentMethod } from './constants';
import type { Card, FixedExpense, Installment, MonthOverride, VariableExpense } from './types';

/**
 * Limpeza única dos dados gravados por versões antigas do app, antes de ir para o servidor:
 * - forma de pagamento com o id ou o nome de um cartão vira `cartao` + `card`;
 * - `card` (e o `itemId` das faturas) com o nome do cartão vira o id dele.
 * Roda no upgrade do IndexedDB (v7) e na importação de backup. Depois que os dados subirem
 * para o servidor, este arquivo pode sair.
 */
export interface LegacyLists {
  cards: Card[];
  fixedExpenses: FixedExpense[];
  variableExpenses: VariableExpense[];
  installments: Installment[];
  monthOverrides: MonthOverride[];
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();

function cardResolver(cards: Card[]): (key: string) => string | null {
  const ids = new Set(cards.map((card) => card.id));
  const byName = new Map<string, string>();
  cards.forEach((card) => {
    const name = normalize(card.name);
    if (name && !byName.has(name)) byName.set(name, card.id);
  });
  return (key) => (ids.has(key) ? key : (byName.get(normalize(key)) ?? null));
}

type WithPayment = { paymentMethod: string; card?: string | null };

function cleanPayment<T extends WithPayment>(item: T, resolve: (key: string) => string | null): T {
  if (item.paymentMethod && !isPaymentMethod(item.paymentMethod)) {
    const cardId = resolve(item.paymentMethod);
    if (cardId) return { ...item, paymentMethod: 'cartao', card: cardId };
  }
  if (item.paymentMethod === 'cartao' && item.card && item.card !== DEFAULT_CARD_ID) {
    const cardId = resolve(item.card);
    if (cardId && cardId !== item.card) return { ...item, card: cardId };
  }
  return item;
}

const CARD_OVERRIDES: readonly string[] = [
  OVERRIDE_TYPES.CARD_BILL_AMOUNT,
  OVERRIDE_TYPES.CARD_BILL_PAYMENT,
];

export function cleanLegacyRefs<T extends LegacyLists>(data: T): T {
  const resolve = cardResolver(data.cards);
  return {
    ...data,
    fixedExpenses: data.fixedExpenses.map((item) => cleanPayment(item, resolve)),
    variableExpenses: data.variableExpenses.map((item) => cleanPayment(item, resolve)),
    installments: data.installments.map((item) => {
      if (item.card === DEFAULT_CARD_ID) return item;
      const cardId = resolve(item.card);
      return cardId && cardId !== item.card ? { ...item, card: cardId } : item;
    }),
    monthOverrides: data.monthOverrides.map((item) => {
      if (!CARD_OVERRIDES.includes(item.type) || item.itemId === DEFAULT_CARD_ID) return item;
      const cardId = resolve(item.itemId);
      return cardId && cardId !== item.itemId ? { ...item, itemId: cardId } : item;
    }),
  };
}
