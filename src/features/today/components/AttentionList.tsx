import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCardProjections,
  selectCards,
  selectMonthFixedExpenses,
  selectMonthRevenues,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { faceStyle } from '../../../shared/ui/cardFace/CardFaceView';
import { CategoryGlyph } from '../../../shared/ui/category/CategoryTile';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { Icon } from '../../../shared/ui/icons/Icon';
import { showToast } from '../../../shared/ui/Toast';
import { t } from '../i18n';
import { selectAttention, type AttentionItem } from './attention';

/** Quantas linhas que não estão atrasadas aparecem antes do "ver mais" (atrasadas: todas). */
const LIMIT = 6;

interface AttentionListProps {
  /** Abre Cartões já na fatura do cartão. */
  onOpenCards: (cardId?: string) => void;
  /** Abre Contas do mês já com o item selecionado. */
  onOpenCommitments: (itemId?: string) => void;
}

/** "Vencida há 5 dias", "Vence em 3 dias", "Fecha amanhã"… */
function whenText(item: AttentionItem): string {
  const { days } = item;
  const day = Number(item.date.slice(8, 10));
  switch (item.kind) {
    case 'setup':
      return t('attention.setupHint');
    case 'closing':
      return days === 0
        ? t('attention.closesToday')
        : days === 1
          ? t('attention.closesTomorrow')
          : t('attention.closesIn', { days });
    case 'revenue':
      return days < 0 || days === 0
        ? t('attention.revenueConfirm', { day })
        : t('attention.revenueIn', { days, day });
    default:
      if (days < -1)
        return t(item.kind === 'bill' ? 'attention.billLate' : 'attention.late', { days: -days });
      if (days === -1)
        return t(item.kind === 'bill' ? 'attention.billLateOne' : 'attention.lateOne');
      if (days === 0) return t('attention.dueToday');
      if (days === 1) return t('attention.dueTomorrow');
      return t('attention.dueIn', { days, day });
  }
}

function titleText(item: AttentionItem): string {
  if (item.kind === 'bill') {
    return t('attention.bill', {
      name: item.name,
      month: formatMonthName(item.date.slice(0, 7)),
    });
  }
  if (item.kind === 'closing') return t('attention.closing', { name: item.name });
  if (item.kind === 'setup') return t('attention.setup', { name: item.name });
  return item.name;
}

/**
 * "Precisa de atenção" (TELAS-04): o que pagar ou conferir, logo depois do herói. Cada linha
 * abre o item já selecionado, e a ação mais comum fica na própria linha: "Paguei" na fatura
 * fechada, o círculo de pago na conta e o de recebido na receita. Fixas e parcelas no cartão
 * não aparecem soltas: já estão na fatura.
 */
export function AttentionList({ onOpenCards, onOpenCommitments }: AttentionListProps) {
  const fixed = useFinanceSelector(selectMonthFixedExpenses);
  const revenues = useFinanceSelector(selectMonthRevenues);
  const projections = useFinanceSelector(selectCardProjections);
  const cards = useFinanceSelector(selectCards);
  const monthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const { setCardBillPaidForCycle, toggleMonthPaid, setMonthRevenueReceived } =
    useMonthOverridesActions();
  const current = monthKey === today.slice(0, 7);
  const all = selectAttention(fixed, revenues, projections, monthKey, today);
  const late = all.filter((item) => item.late);
  const shown = [...late, ...all.filter((item) => !item.late).slice(0, LIMIT)];
  const more = all.length - shown.length;

  const open = (item: AttentionItem) =>
    item.cardId ? onOpenCards(item.cardId) : onOpenCommitments(item.targetId);

  const payBill = (item: AttentionItem) => {
    const entry = item.bill;
    if (!entry || !item.cardId) return;
    const cardId = item.cardId;
    const title = titleText(item);
    setCardBillPaidForCycle(cardId, entry.cycle, true, entry.status.total);
    showToast({
      text: t('attention.billPaid', { title, amount: formatBRL(entry.status.remaining) }),
      action: {
        label: t('attention.undo'),
        onClick: () =>
          setCardBillPaidForCycle(
            cardId,
            entry.cycle,
            entry.status.paidAmount !== null,
            entry.status.paidAmount ?? undefined
          ),
      },
    });
  };
  const payFixed = (item: AttentionItem, paid: boolean) => {
    toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, item.targetId, paid);
    showToast({
      text: t('attention.fixedPaid', { name: item.name }),
      action: {
        label: t('attention.undo'),
        onClick: () => toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, item.targetId, !paid),
      },
    });
  };
  const receive = (item: AttentionItem, received: boolean) => {
    setMonthRevenueReceived(item.targetId, received);
    showToast({
      text: t('attention.received', { name: item.name }),
      action: {
        label: t('attention.undo'),
        onClick: () => setMonthRevenueReceived(item.targetId, !received),
      },
    });
  };

  const trailing = (item: AttentionItem) => {
    switch (item.action) {
      case 'payBill':
        return (
          <button
            type="button"
            className="btn btn-soft attn-pay"
            aria-label={t('attention.payBillLabel', {
              title: titleText(item),
              amount: formatBRL(item.amount ?? 0),
            })}
            onClick={() => payBill(item)}
          >
            {t('attention.payBill')}
          </button>
        );
      case 'payFixed':
        return (
          <PaidStatus
            variant="circle"
            late={item.late}
            paid={false}
            paidLabel={t('attention.paid')}
            todoLabel={t('attention.markPaid')}
            name={item.name}
            onChange={(paid) => payFixed(item, paid)}
          />
        );
      case 'receive':
        return (
          <PaidStatus
            variant="circle"
            paid={false}
            paidLabel={t('attention.receivedLabel')}
            todoLabel={t('attention.markReceived')}
            name={item.name}
            onChange={(value) => receive(item, value)}
          />
        );
      default:
        return null;
    }
  };

  return (
    <section aria-labelledby="attention-title" className="attention">
      <div className="sec">
        <h3 id="attention-title">
          {current
            ? t('attention.title')
            : t('attention.titleMonth', { month: formatMonthName(monthKey) })}
        </h3>
        <button type="button" className="more" onClick={() => onOpenCommitments()}>
          {more > 0 ? t('attention.moreCount', { count: more }) : t('attention.more')}
        </button>
      </div>
      <div className="list">
        {shown.length === 0 ? (
          <p className="empty">
            {current ? t('attention.empty', { days: 7 }) : t('attention.emptyMonth')}
          </p>
        ) : (
          shown.map((item) => {
            const card = item.cardId ? cards.find((entry) => entry.id === item.cardId) : undefined;
            return (
              <div className={`row attn-${item.kind}${item.late ? ' late' : ''}`} key={item.key}>
                <button type="button" className="row-main" onClick={() => open(item)}>
                  <span className="tile" aria-hidden="true">
                    {item.kind === 'setup' ? (
                      <Icon name="warn" />
                    ) : item.kind === 'revenue' ? (
                      <CategoryGlyph category="receita" />
                    ) : (
                      Number(item.date.slice(8, 10))
                    )}
                  </span>
                  <span className="tx">
                    <b>{titleText(item)}</b>
                    <span>
                      {card ? (
                        <span className="tag bank" style={faceStyle(card.color, card.name)}>
                          {item.name}
                        </span>
                      ) : null}
                      {whenText(item)}
                    </span>
                    {item.amount !== null ? (
                      <span className="attn-amt num" aria-hidden="true">
                        {item.kind === 'revenue' ? '+ ' : ''}
                        {formatBRL(item.amount)}
                      </span>
                    ) : null}
                  </span>
                  {item.amount !== null ? (
                    <span className="val num">
                      {item.kind === 'revenue' ? '+ ' : ''}
                      {formatBRL(item.amount)}
                    </span>
                  ) : null}
                  <Icon name="chev" className="upcoming-chev" />
                </button>
                {trailing(item)}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
