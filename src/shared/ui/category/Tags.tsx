import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '../../domain/constants';
import type { CardBillItem } from '../../domain/types';
import { normalizeCardName } from '../../lib/i18n';
import { getExpenseCard } from '../../selectors/summarySelectors';
import { faceStyle } from '../cardFace/CardFaceView';
import { t } from './i18n';

/**
 * Chip do meio de pagamento: no cartão, o nome do banco na cor dele; senão Pix, débito
 * ou boleto, cada um com a sua cor.
 */
export function PayTag({
  item,
  cards,
}: {
  item: { paymentMethod?: string; card?: string | null };
  cards: readonly CardBillItem[];
}) {
  const cardId = getExpenseCard(item);
  if (cardId) {
    const card = cards.find((entry) => entry.id === cardId);
    const name = card ? normalizeCardName(card.name) : normalizeCardName(String(cardId));
    return (
      <span className="tag bank" style={faceStyle(card?.color, card?.name ?? name)}>
        {name || t('card.noName')}
      </span>
    );
  }
  const method = item.paymentMethod ?? '';
  if (!isPaymentMethod(method)) return method ? <span className="tag">{method}</span> : null;
  return <span className={`tag ${method}`}>{PAYMENT_METHOD_LABELS[method]}</span>;
}

/** Chip de prazo pelo número de dias até o vencimento (negativo: atrasado). */
export function DueTag({ days, tone = 'soon' }: { days: number; tone?: 'soon' | 'receita' }) {
  if (days < 0) {
    return (
      <span className="tag late">
        {days === -1 ? t('due.lateOne') : t('due.late', { days: -days })}
      </span>
    );
  }
  if (days > 7) return null;
  const text = days === 0 ? t('due.today') : days === 1 ? t('due.tomorrow') : t('due.in', { days });
  return <span className={`tag ${tone}`}>{text}</span>;
}
