import type { ReactNode } from 'react';
import type { CardBillItem, VariableExpense } from '../../../../shared/domain/types';
import { formatBRL } from '../../../../shared/lib/format/currency';
import {
  formatMonthName,
  formatPercent,
  formatWeekdayDate,
} from '../../../../shared/lib/format/intl';
import { paymentLabel, sentenceCase } from '../../../../shared/lib/format/labels';
import { CATEGORY_LABELS } from '../../../../shared/ui/constants';
import { RichText } from '../../../../shared/ui/RichText';
import { t } from '../../i18n';

interface EntryDetailProps {
  item: VariableExpense | null;
  cards: CardBillItem[];
  cardNames: Record<string, string>;
  free: number;
  isBiggest: boolean;
  /** Ações (Editar/Excluir ou a confirmação de exclusão). */
  actions: ReactNode;
  /** Fecha o detalhe e volta a mostrar só as categorias. */
  onClose?: () => void;
}

/** Painel de detalhe do desktop (lista + detalhe lado a lado). */
export function EntryDetail({
  item,
  cards,
  cardNames,
  free,
  isBiggest,
  actions,
  onClose,
}: EntryDetailProps) {
  if (!item) {
    return (
      <aside className="detail">
        <p className="empty">{t('detail.empty')}</p>
      </aside>
    );
  }
  const cardId = item.paymentMethod === 'cartao' ? item.card : null;
  const card = cardId ? cards.find((entry) => entry.id === cardId) : undefined;
  const category = CATEGORY_LABELS[item.category] ?? item.category;

  return (
    <aside className="detail" aria-labelledby="entry-detail-title">
      <div className="detail-top">
        <p className="detail-date">{formatWeekdayDate(item.date)}</p>
        {onClose ? (
          <button type="button" className="btn btn-ghost detail-close" onClick={onClose}>
            {t('detail.close')}
          </button>
        ) : null}
      </div>
      <h3 id="entry-detail-title">{item.name}</h3>
      <p className="amt">{formatBRL(item.amount)}</p>
      <dl>
        <div>
          <dt>{t('detail.payment')}</dt>
          <dd>{paymentLabel(item, cardNames)}</dd>
        </div>
        <div>
          <dt>{t('detail.category')}</dt>
          <dd>{sentenceCase(category)}</dd>
        </div>
        {cardId ? (
          <div>
            <dt>{t('detail.bill')}</dt>
            <dd>
              {card?.closingDay
                ? t('detail.billValue', { day: card.closingDay })
                : t('detail.billUnknown')}
            </dd>
          </div>
        ) : null}
        {item.notes ? (
          <div>
            <dt>{t('detail.notes')}</dt>
            <dd>{item.notes}</dd>
          </div>
        ) : null}
      </dl>
      {free > 0 ? (
        <p className="weigh">
          <RichText
            text={t('detail.weight', {
              percent: formatPercent((item.amount / free) * 100),
              free: formatBRL(free),
            })}
          />{' '}
          {isBiggest ? t('detail.biggest', { month: formatMonthName(item.monthKey) }) : null}
        </p>
      ) : null}
      <div className="acts">{actions}</div>
    </aside>
  );
}
