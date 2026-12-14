import type { CardBillItem } from '../../../shared/domain/types';
import { normalizeCaptureText } from './tokenizer';

export interface MatchedCard {
  id: string;
  name: string;
}

/** Apelidos comuns por id de cartão (já normalizados). */
const CARD_ALIASES: Record<string, string[]> = {
  nubank: ['nu', 'roxinho'],
  itau: ['ita'],
  c6: ['c6 bank'],
  inter: ['banco inter'],
};

function toSearchable(value: string) {
  return ` ${normalizeCaptureText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

export function matchCard(input: string, cards: CardBillItem[]): MatchedCard | null {
  const searchableInput = toSearchable(input);

  for (const card of cards) {
    const terms = [card.name, card.id, ...(CARD_ALIASES[normalizeCaptureText(card.id)] || [])];
    if (terms.some((term) => searchableInput.includes(toSearchable(term)))) {
      return { id: card.id, name: card.name };
    }
  }

  return null;
}
