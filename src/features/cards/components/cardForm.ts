import type { CardBillItem } from '../../../shared/domain/types';
import { detectBankColor } from '../../../shared/lib/bankColors';
import { parseMoneyInput } from '../../../shared/lib/format/moneyInput';

export interface CardFormState {
  name: string;
  dueDay: string;
  closingDay: string;
  /** Fatura do mês (só no cadastro). */
  bill: string;
}

export interface CardFormPayload {
  name: string;
  dueDay: number | null;
  closingDay: number | null;
  initialBill: number | null;
}

export function createCardId(name: string) {
  return name.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
}

export const emptyCardForm = (): CardFormState => ({
  name: '',
  dueDay: '',
  closingDay: '',
  bill: '',
});

export const cardToForm = (card: CardBillItem): CardFormState => ({
  name: card.name,
  dueDay: card.dueDay ? String(card.dueDay) : '',
  closingDay: card.closingDay ? String(card.closingDay) : '',
  bill: '',
});

export function buildCardPayload(form: CardFormState): CardFormPayload | null {
  const name = form.name.trim();
  if (!name || !createCardId(name)) return null;
  return {
    name,
    dueDay: form.dueDay ? Number(form.dueDay) : null,
    closingDay: form.closingDay ? Number(form.closingDay) : null,
    initialBill: parseMoneyInput(form.bill, { allowZero: false }),
  };
}

/**
 * Cartão novo a partir do formulário (id derivado do nome, cor do banco detectada). Guarda
 * o dia do cadastro: faturas que venceram antes dele não são cobradas (DADOS-25).
 */
export function createCard(payload: CardFormPayload, today?: string): CardBillItem {
  const card: CardBillItem = { id: createCardId(payload.name), name: payload.name };
  if (today) card.createdOn = today;
  const color = detectBankColor(payload.name);
  if (color) card.color = color;
  if (payload.dueDay !== null) card.dueDay = payload.dueDay;
  if (payload.closingDay !== null) card.closingDay = payload.closingDay;
  return card;
}

/** Aplica a edição; a cor só é detectada se o cartão ainda não tiver uma. */
export function applyCardEdit(card: CardBillItem, payload: CardFormPayload): CardBillItem {
  const next: CardBillItem = {
    ...card,
    name: payload.name,
    dueDay: payload.dueDay,
    closingDay: payload.closingDay,
  };
  const detected = detectBankColor(payload.name);
  if (!card.color && detected) next.color = detected;
  return next;
}
