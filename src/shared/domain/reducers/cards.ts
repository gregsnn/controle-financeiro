import type { Card, CardBillItem } from '../types';

function normalizeCard(card: CardBillItem, order: number): Card {
  const normalized: Card = { id: card.id, name: card.name, order };
  if (card.color) normalized.color = card.color;
  if (card.dueDay !== undefined) normalized.dueDay = card.dueDay;
  if (card.closingDay !== undefined) normalized.closingDay = card.closingDay;
  if (card.createdOn) normalized.createdOn = card.createdOn;
  return normalized;
}

function sameCard(a: Card, b: Card): boolean {
  return (
    a.name === b.name &&
    a.color === b.color &&
    a.dueDay === b.dueDay &&
    a.closingDay === b.closingDay &&
    a.createdOn === b.createdOn &&
    a.order === b.order
  );
}

export function sortCards<T extends Card>(cards: T[]): T[] {
  return [...cards].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/**
 * Compara a lista nova de cartões (na ordem da tela) com a atual e devolve só o que
 * mudou: cartões novos/alterados para gravar e ids removidos.
 */
export function diffCards(
  current: Card[],
  next: CardBillItem[]
): { list: Card[]; changed: Card[]; removedIds: string[] } {
  const currentById = new Map(current.map((card) => [card.id, card]));
  const list = next.map((card, index) => {
    const normalized = normalizeCard(card, index);
    const existing = currentById.get(card.id);
    return existing && sameCard(existing, normalized) ? existing : normalized;
  });
  const nextIds = new Set(list.map((card) => card.id));
  return {
    list,
    changed: list.filter((card) => currentById.get(card.id) !== card),
    removedIds: current.filter((card) => !nextIds.has(card.id)).map((card) => card.id),
  };
}
