import type { CardBillItem } from '../../../shared/domain/types';
import { cardTerms } from './bankWords';
import { normalizeCaptureText } from './tokenizer';

export interface MatchedCard {
  id: string;
  name: string;
}

function toSearchable(value: string) {
  return ` ${normalizeCaptureText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

/**
 * Cartão citado na frase: pelo nome, pelo id ou por um apelido do banco ("nu", "san").
 * Os apelidos valem pelo nome do cartão, não só pelo id ("card_nu" chamado "Nubank").
 */
export function matchCard(input: string, cards: CardBillItem[]): MatchedCard | null {
  const searchableInput = toSearchable(input);

  for (const card of cards) {
    if (cardTerms(card).some((term) => searchableInput.includes(toSearchable(term)))) {
      return { id: card.id, name: card.name };
    }
  }

  return null;
}
