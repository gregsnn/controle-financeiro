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

/**
 * Formas de pagamento conhecidas. "dinheiro" e "vale" (VR/VA) entraram depois (DADOS-10):
 * registros e backups antigos só têm as quatro primeiras e continuam valendo como estão.
 */
export const ALLOWED_PAYMENT_METHODS = [
  'boleto',
  'pix',
  'debito',
  'cartao',
  'dinheiro',
  'vale',
] as const;

export type PaymentMethod = (typeof ALLOWED_PAYMENT_METHODS)[number];

/** Meios de pagamento na ordem mostrada nos formulários (fonte única). */
export const PAYMENT_METHODS = [
  'pix',
  'debito',
  'boleto',
  'cartao',
  'dinheiro',
  'vale',
] as const satisfies readonly PaymentMethod[];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  debito: 'Débito',
  boleto: 'Boleto',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  vale: 'Vale (VR/VA)',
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

export type { Theme } from './types';
