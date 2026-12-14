import { useMemo } from 'react';
import { buildCardLabelMap } from '../../domain/constants';
import type { CardBillItem } from '../../domain/types';
import { useI18n } from '../../lib/i18n';

const NO_CARDS: CardBillItem[] = [];

export function useCardList(cardList?: CardBillItem[]): CardBillItem[] {
  return cardList ?? NO_CARDS;
}

/** `cardLabelMap` memoizado com o nome traduzido de cada cartão. */
export function useCardLabelMap(cards: CardBillItem[]): Record<string, string> {
  const { normalizeCardName } = useI18n();
  return useMemo(() => buildCardLabelMap(cards, normalizeCardName), [cards, normalizeCardName]);
}
