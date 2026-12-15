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
import { CommitmentList } from '../../../shared/ui/crud/CommitmentList';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isIntegerIn,
  moneyCheck,
} from '../../../shared/ui/crud/formValidation';
import { CategoryTile } from '../../../shared/ui/category/CategoryTile';
import type { CommitmentGroup } from '../../../shared/ui/crud/CommitmentList';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { t } from '../i18n';
import { InstallmentForm, type InstallmentFormState } from './InstallmentForm';
import {
  buildInstallmentPayload,
  createInstallmentEditForm,
  installmentNumberInMonth,
  createInstallmentEmptyForm,
} from './installmentFormHelpers';

type InstallmentPayload = NonNullable<ReturnType<typeof buildInstallmentPayload>>;

const GROUPS: CommitmentGroup[] = [
  { id: 'ending', title: t('group.ending'), tile: t('group.ending'), tone: 'brand' },
  { id: 'ongoing', title: t('group.ongoing'), tile: t('group.ongoing'), tone: 'later' },
  { id: 'done', title: t('group.done'), tile: t('group.doneTile'), tone: 'done' },
];

/** Até quantas parcelas restantes o parcelamento "termina logo". */
const ENDING_WITHIN = 2;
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
  title: t('section.title'),
  add: t('section.add'),
  empty: t('section.empty'),
  edit: t('row.edit'),
  close: t('row.close'),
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

/** Parcelas que vencem no mês, em Compromissos. */
export function InstallmentCommitments() {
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
  const total = items.reduce((sum, item) => sum + Number(item.installmentValue || 0), 0);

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

  return (
    <>
      <CommitmentList<MonthViewInstallment, InstallmentFormState, InstallmentPayload>
        labels={LABELS}
        items={items}
        total={t('section.total', {
          amount: formatBRL(total),
          paid: items.filter((item) => item.paid).length,
          count: items.length,
        })}
        actions={{
          add: (payload) => add('installments', payload),
          update: (id, payload) => update('installments', id, payload),
          remove: (id) => removal.close('installments', id),
        }}
        canErase={(item) => canEraseCommitment(item, today)}
        onErase={(id) => removal.erase('installments', id)}
        emptyForm={() => createInstallmentEmptyForm(cards[0]?.id ?? '', monthKey)}
        toForm={createInstallmentEditForm}
        fromForm={buildInstallmentPayload}
        validate={(form) =>
          firstPending([
            [hasText(form.name), FORM_MESSAGES.name],
            moneyCheck(form.installmentValue),
            [isIntegerIn(form.totalInstallments, 1, 999), FORM_MESSAGES.totalInstallments],
            [hasText(form.startMonth), FORM_MESSAGES.startMonth],
            totalCheck(form),
          ])
        }
        renderForm={(form, setForm) => (
          <InstallmentForm form={form} setForm={setForm} cards={cards} />
        )}
        groups={GROUPS}
        summaryNote={t('group.note', { amount: formatBRL(total) })}
        summaryTotal={t('group.totalTile')}
        renderRow={(item) => {
          const left = item.totalInstallments - item.currentInstallment;
          const cardName =
            cardNames[item.card] ??
            (item.card && item.card !== DEFAULT_CARD_ID
              ? normalizeCardName(item.card)
              : t('card.none'));
          return {
            group: item.paid ? 'done' : left <= ENDING_WITHIN ? 'ending' : 'ongoing',
            amount: Number(item.installmentValue || 0),
            tile: <CategoryTile category={item.category} />,
            subtitle: (
              <>
                {t('row.of', {
                  card: cardName,
                  current: item.currentInstallment,
                  total: item.totalInstallments,
                })}
                <span className="tags">
                  <span className="tag brand">
                    {left <= 0
                      ? t('row.last')
                      : t('row.ends', { month: monthShort(addMonths(monthKey, left)) })}
                  </span>
                </span>
                <Progress current={item.currentInstallment} total={item.totalInstallments} />
              </>
            ),
            value: formatBRL(item.installmentValue),
            extra: (
              <button type="button" className="btn btn-ghost" onClick={() => setSettleId(item.id)}>
                {t('settle.action')}
              </button>
            ),
            trailing: (
              <PaidStatus
                variant="circle"
                paid={item.paid}
                paidLabel={t('row.paid')}
                todoLabel={t('row.markPaid')}
                name={item.name}
                onChange={(paid) =>
                  toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, item.id, paid)
                }
              />
            ),
          };
        }}
      />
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
  );
}
