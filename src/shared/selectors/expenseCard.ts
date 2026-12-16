import { DEFAULT_CARD_ID } from '../domain/constants';

/** Cartão de um gasto pago no cartão (`'outro'` quando o cartão não foi escolhido). */
export function getExpenseCard(item: {
  paymentMethod?: string;
  card?: string | null;
}): string | null {
  return item.paymentMethod === 'cartao' ? item.card || DEFAULT_CARD_ID : null;
}
