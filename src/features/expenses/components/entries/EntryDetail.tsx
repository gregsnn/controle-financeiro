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
import { DetailBody } from '../../../../shared/ui/detail/DetailPanel';
import { RichText } from '../../../../shared/ui/RichText';
import { t } from '../../i18n';

interface EntryDetailProps {
  item: VariableExpense;
  cards: CardBillItem[];
  cardNames: Record<string, string>;
  free: number;
  isBiggest: boolean;
  /** Ações (Editar/Excluir ou a confirmação de exclusão). */
  actions: ReactNode;
}

/** Corpo do detalhe de um gasto: data, valor, dados, peso no mês e ações (TELAS-08). */
export function EntryDetail({
  item,
  cards,
  cardNames,
  free,
  isBiggest,
  actions,
}: EntryDetailProps) {
  const cardId = item.paymentMethod === 'cartao' ? item.card : null;
  const card = cardId ? cards.find((entry) => entry.id === cardId) : undefined;
  const category = CATEGORY_LABELS[item.category] ?? item.category;
  const rows: Array<readonly [string, ReactNode]> = [
    [t('detail.payment'), paymentLabel(item, cardNames)],
    [t('detail.category'), sentenceCase(category)],
  ];
  if (cardId) {
    rows.push([
      t('detail.bill'),
      card?.closingDay ? t('detail.billValue', { day: card.closingDay }) : t('detail.billUnknown'),
    ]);
  }
  if (item.notes) rows.push([t('detail.notes'), item.notes]);

  return (
    <DetailBody
      kicker={t('detail.gasto', { date: formatWeekdayDate(item.date) })}
      amount={formatBRL(item.amount)}
      rows={rows}
      actions={actions}
    >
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
    </DetailBody>
  );
}
