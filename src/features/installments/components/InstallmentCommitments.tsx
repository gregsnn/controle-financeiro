import { useMemo, useState } from 'react';
import { DEFAULT_CARD_ID, OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { MonthViewInstallment } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { addMonths, parseMonthKey } from '../../../shared/lib/dates';
import { formatMonthName, getDateFormat } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectInstallments,
  selectMonthInstallments,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import {
  canEraseCommitment,
  planInstallmentSettle,
  useUndoableRemoval,
} from '../../../shared/state/useUndoableRemoval';
import { ConfirmModal } from '../../../shared/ui/modals';
import { showToast } from '../../../shared/ui/Toast';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isIntegerIn,
  moneyCheck,
} from '../../../shared/ui/crud/formValidation';
import { CategoryTile } from '../../../shared/ui/category/CategoryTile';
import { CATEGORY_LABELS } from '../../../shared/ui/constants';
import { sentenceCase } from '../../../shared/lib/format/labels';
import type { CommitmentEntry, CommitmentSource } from '../../../shared/ui/crud/CommitmentBoard';
import { SingleCommitmentBoard } from '../../../shared/ui/crud/SingleCommitmentBoard';
import { useCommitmentCrud } from '../../../shared/ui/crud/useCommitmentCrud';
import { DetailBody } from '../../../shared/ui/detail/DetailPanel';
import { t } from '../i18n';
import { InstallmentForm, type InstallmentFormState } from './InstallmentForm';
import {
  buildInstallmentPayload,
  createInstallmentEditForm,
  installmentNumberInMonth,
  createInstallmentEmptyForm,
} from './installmentFormHelpers';

type InstallmentPayload = NonNullable<ReturnType<typeof buildInstallmentPayload>>;

/** Acima disso a barra vira contínua (segmentos finos demais). */
const MAX_SEGMENTS = 24;

const monthShort = (monthKey: string) => {
  const date = parseMonthKey(monthKey);
  const month = getDateFormat({ month: 'short' }).format(date).replace('.', '');
  return `${month}/${date.getFullYear()}`;
};

function Progress({ current, total }: { current: number; total: number }) {
  const label = t('row.meter', { current, total });
  if (total > MAX_SEGMENTS) {
    return (
      <span className="meter-seg" role="img" aria-label={label}>
        <i className="on" style={{ flex: current }} />
        <i style={{ flex: Math.max(total - current, 0) }} />
      </span>
    );
  }
  return (
    <span className="meter-seg" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} className={index < current ? 'on' : undefined} />
      ))}
    </span>
  );
}

const LABELS = {
  modal: {
    create: { title: t('modal.createTitle'), submitLabel: t('modal.createSubmit') },
    edit: { title: t('modal.editTitle'), submitLabel: t('modal.editSubmit') },
  },
  closeConfirm: {
    title: (name: string) => t('delete.title', { name }),
    message: (name: string) => t('delete.message', { name }),
    confirm: t('delete.confirm'),
    cancel: t('delete.cancel'),
  },
  closed: (name: string) => t('delete.done', { name }),
  undo: t('delete.undo'),
  erase: {
    action: t('erase.action'),
    title: (name: string) => t('erase.title', { name }),
    message: (name: string) => t('erase.message', { name }),
    confirm: t('erase.confirm'),
    cancel: t('delete.cancel'),
    done: (name: string) => t('erase.done', { name }),
  },
};

/**
 * Parcelas do mês para Contas do mês. Parcela no cartão entra na fatura (TELAS-07): sem
 * círculo de paga, fora da contagem de pagas, com "ver fatura". Detalhe com Quitar, Editar,
 * Encerrar e Excluir.
 */
export function useInstallmentCommitments(): CommitmentSource {
  const items = useFinanceSelector(selectMonthInstallments);
  const cards = useFinanceSelector(selectCards);
  const monthKey = useFinanceSelector(selectViewMonth);
  const rawItems = useFinanceSelector(selectInstallments);
  const today = useFinanceSelector(selectToday);
  const { add, update } = useFinanceActions();
  const removal = useUndoableRemoval();
  /** Total menor que a parcela do mês visto faria o parcelamento sumir sem aviso. */
  const totalCheck = (form: InstallmentFormState) => {
    const raw = form.editingId ? rawItems.find((item) => item.id === form.editingId) : undefined;
    const n = raw
      ? installmentNumberInMonth(raw.currentInstallment, form.startMonth, monthKey)
      : null;
    const total = Number(form.totalInstallments);
    const ok = n === null || !Number.isInteger(total) || total >= n;
    return [
      ok,
      t('form.totalBelowCurrent', { month: formatMonthName(monthKey), n: n ?? 0 }),
    ] as const;
  };
  const { toggleMonthPaid } = useMonthOverridesActions();
  const [settleId, setSettleId] = useState<string | null>(null);
  const settleItem = settleId ? rawItems.find((item) => item.id === settleId) : undefined;
  const settleCard = settleItem ? cards.find((card) => card.id === settleItem.card) : undefined;
  const settlePlan = settleItem ? planInstallmentSettle(settleItem, settleCard, today) : null;
  const settleCardName = settleCard ? normalizeCardName(settleCard.name) : t('card.none');
  const cardNames = useMemo(
    () => Object.fromEntries(cards.map((card) => [card.id, normalizeCardName(card.name)])),
    [cards]
  );

  const confirmSettle = () => {
    const item = settleItem;
    const plan = settlePlan;
    setSettleId(null);
    if (!item || !plan) return;
    const undo = removal.settle(item.id, (count) =>
      t('settle.expenseName', { name: item.name, count })
    );
    if (!undo) {
      showToast({ text: t('settle.nothing') });
      return;
    }
    showToast({
      text: t('settle.done', {
        name: item.name,
        amount: formatBRL(plan.amount),
        card: settleCardName,
      }),
      action: { label: t('delete.undo'), onClick: undo },
    });
  };

  const crud = useCommitmentCrud<MonthViewInstallment, InstallmentFormState, InstallmentPayload>({
    labels: LABELS,
    actions: {
      add: (payload) => add('installments', payload),
      update: (id, payload) => update('installments', id, payload),
      remove: (id) => removal.close('installments', id),
    },
    onErase: (id) => removal.erase('installments', id),
    emptyForm: () => createInstallmentEmptyForm(cards[0]?.id ?? '', monthKey),
    toForm: createInstallmentEditForm,
    fromForm: buildInstallmentPayload,
    validate: (form) =>
      firstPending([
        [hasText(form.name), FORM_MESSAGES.name],
        moneyCheck(form.installmentValue),
        [isIntegerIn(form.totalInstallments, 1, 999), FORM_MESSAGES.totalInstallments],
        [hasText(form.startMonth), FORM_MESSAGES.startMonth],
        totalCheck(form),
      ]),
    renderForm: (form, setForm) => <InstallmentForm form={form} setForm={setForm} cards={cards} />,
  });

  const entries = items.map((item): CommitmentEntry => {
    const card =
      item.card && item.card !== DEFAULT_CARD_ID
        ? (cards.find((entry) => entry.id === item.card) ?? null)
        : null;
    const cardName =
      cardNames[item.card] ??
      (item.card && item.card !== DEFAULT_CARD_ID ? normalizeCardName(item.card) : t('card.none'));
    const amount = Number(item.installmentValue || 0);
    const left = item.totalInstallments - item.currentInstallment;
    const state = card ? 'card' : item.paid ? 'done' : 'open';
    const pay = (paid: boolean) =>
      toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, item.id, paid);
    const ends =
      left <= 0 ? t('row.last') : t('row.ends', { month: monthShort(addMonths(monthKey, left)) });
    return {
      id: item.id,
      kind: 'parcelas',
      name: item.name,
      amount,
      flow: 'out',
      day: card?.dueDay ?? null,
      state,
      card,
      tile: <CategoryTile category={item.category} />,
      subtitle: (
        <>
          {t('row.of', {
            card: cardName,
            current: item.currentInstallment,
            total: item.totalInstallments,
          })}
          <span className="tags">
            <span className="tag brand">{ends}</span>
          </span>
          <Progress current={item.currentInstallment} total={item.totalInstallments} />
        </>
      ),
      check: card
        ? undefined
        : {
            paid: item.paid,
            paidLabel: t('row.paid'),
            todoLabel: t('row.markPaid'),
            onChange: pay,
          },
      detail: (
        <DetailBody
          kicker={t('detail.kicker', {
            current: item.currentInstallment,
            total: item.totalInstallments,
            card: cardName,
          })}
          amount={formatBRL(amount)}
          rows={[
            [
              t('detail.status'),
              card
                ? t('detail.statusCard')
                : item.paid
                  ? t('detail.statusPaid')
                  : t('detail.statusOpen'),
            ],
            [t('detail.payment'), card ? cardName : t('card.noneOption')],
            [
              t('detail.left'),
              left > 0
                ? t('detail.leftValue', { count: left, amount: formatBRL(left * amount) })
                : t('detail.leftNone'),
            ],
            [t('detail.ends'), ends],
            [t('detail.total'), formatBRL(amount * item.totalInstallments)],
            [
              t('detail.categoryLabel'),
              sentenceCase(CATEGORY_LABELS[item.category] ?? item.category),
            ],
          ]}
          actions={
            <>
              {card ? null : (
                <button
                  type="button"
                  className={item.paid ? 'btn btn-ghost' : 'btn btn-primary'}
                  onClick={() => {
                    pay(!item.paid);
                    if (!item.paid) showToast({ text: t('detail.payDone', { name: item.name }) });
                  }}
                >
                  {item.paid ? t('detail.unpay') : t('detail.pay', { amount: formatBRL(amount) })}
                </button>
              )}
              {left > 0 ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSettleId(item.id)}
                >
                  {t('settle.action')}
                </button>
              ) : null}
              <button type="button" className="btn btn-ghost" onClick={() => crud.openEdit(item)}>
                {t('row.edit')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => crud.askClose(item)}>
                {t('row.close')}
              </button>
              {canEraseCommitment(item, today) ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => crud.askErase(item)}
                >
                  {t('erase.action')}
                </button>
              ) : null}
            </>
          }
        />
      ),
    };
  });

  return {
    kind: 'parcelas',
    entries,
    addLabel: t('kind'),
    addButton: t('section.add'),
    empty: t('section.empty'),
    openCreate: crud.openCreate,
    modals: (
      <>
        {crud.modals}
        <ConfirmModal
          open={settleId !== null}
          title={t('settle.title', { name: settleItem?.name ?? '' })}
          message={
            settlePlan
              ? t('settle.message', {
                  amount: formatBRL(settlePlan.amount),
                  count: settlePlan.count,
                  card: settleCardName,
                })
              : t('settle.nothing')
          }
          confirmLabel={t('settle.confirm', { amount: formatBRL(settlePlan?.amount ?? 0) })}
          cancelLabel={t('delete.cancel')}
          onConfirm={confirmSettle}
          onCancel={() => setSettleId(null)}
        />
      </>
    ),
  };
}

/** Só as parcelas do mês, na grade de Contas do mês. */
export function InstallmentCommitments({ focusId }: { focusId?: string }) {
  return <SingleCommitmentBoard source={useInstallmentCommitments()} focusId={focusId} />;
}
