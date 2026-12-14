import type { CardBillItem } from './types';

export const OVERRIDE_TYPES = {
  FIXED_EXPENSE: 'fixedExpense',
  FIXED_EXPENSE_PAYMENT: 'fixedExpensePayment',
  REVENUE: 'revenue',
  REVENUE_AMOUNT: 'revenueAmount',
  REVENUE_PAYMENT: 'revenuePayment',
  INSTALLMENT_PAYMENT: 'installmentPayment',
  CARD_BILL_AMOUNT: 'cardBillAmount',
  CARD_BILL_PAYMENT: 'cardBillPayment',
} as const;

export type OverrideType = (typeof OVERRIDE_TYPES)[keyof typeof OVERRIDE_TYPES];

export const ALLOWED_PAYMENT_METHODS = ['boleto', 'pix', 'debito', 'cartao'] as const;

export type PaymentMethod = (typeof ALLOWED_PAYMENT_METHODS)[number];

/** Meios de pagamento na ordem mostrada nos formulários (fonte única). */
export const PAYMENT_METHODS = [
  'pix',
  'debito',
  'boleto',
  'cartao',
] as const satisfies readonly PaymentMethod[];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  debito: 'Débito',
  boleto: 'Boleto',
  cartao: 'Cartão',
};

export function isPaymentMethod(value: string): value is PaymentMethod {
  return (ALLOWED_PAYMENT_METHODS as readonly string[]).includes(value);
}

/** Mapa id do cartão → nome exibido (fonte única do `cardLabelMap`). */
export function buildCardLabelMap(
  cards: readonly CardBillItem[],
  displayName: (name: string) => string = (name) => name
): Record<string, string> {
  return Object.fromEntries(cards.map((card) => [card.id, displayName(card.name)]));
}

export const DEFAULT_CARD_ID = 'outro';

export const ALLOWED_BILL_CARDS = [DEFAULT_CARD_ID] as const;

export type BillCard = string;

export const PIE_MODES = ['categories', 'cards', 'cardsStatus'] as const;

export type PieMode = (typeof PIE_MODES)[number];

export const PAID_COLOR = '#1D9E75';
export const UNPAID_COLOR = '#D85A30';

export type { Theme } from './types';
