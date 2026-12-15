import { useMemo } from 'react';
import type { MonthViewRevenue } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectMonthRevenueAmounts,
  selectMonthRevenues,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { canEraseCommitment, useUndoableRemoval } from '../../../shared/state/useUndoableRemoval';
import { CommitmentList, type CommitmentGroup } from '../../../shared/ui/crud/CommitmentList';
import { CategoryGlyph, CategoryTile } from '../../../shared/ui/category/CategoryTile';
import { DueTag } from '../../../shared/ui/category/Tags';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  moneyCheck,
} from '../../../shared/ui/crud/formValidation';
import { MonthAmountField } from '../../../shared/ui/crud/MonthAmountField';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { t } from '../i18n';
import { RevenueForm, type RevenueFormState } from './RevenueForm';
import {
  buildRevenuePayload,
  createRevenueEditForm,
  createRevenueEmptyForm,
  toRevenueCreateItem,
  toRevenueEditItem,
} from './revenueFormHelpers';

type RevenuePayload = NonNullable<ReturnType<typeof buildRevenuePayload>>;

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

const GROUPS: CommitmentGroup[] = [
  { id: 'pending', title: t('group.pending'), tile: t('group.pending'), tone: 'receita' },
  { id: 'done', title: t('group.done'), tile: t('group.done'), tone: 'done' },
];

/** Receitas do mês em Compromissos: recebido/previsto, valor do mês e CRUD. */
export function RevenueCommitments({ autoCreate = false }: { autoCreate?: boolean }) {
  const items = useFinanceSelector(selectMonthRevenues);
  const amounts = useFinanceSelector(selectMonthRevenueAmounts);
  const monthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const current = monthKey === today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const { add, update } = useFinanceActions();
  const removal = useUndoableRemoval();
  const { setMonthRevenueReceived, setMonthRevenueAmount } = useMonthOverridesActions();
  const sorted = useMemo(
    () => [...items].sort((a, b) => (a.paymentDay ?? 1) - (b.paymentDay ?? 1)),
    [items]
  );
  const total = sorted.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const received = sorted
    .filter((item) => item.received)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return (
    <CommitmentList<MonthViewRevenue, RevenueFormState, RevenuePayload>
      labels={LABELS}
      items={sorted}
      autoCreate={autoCreate}
      total={t('section.total', { amount: formatBRL(total), received: formatBRL(received) })}
      actions={{
        add: (payload) => add('revenues', toRevenueCreateItem(payload)),
        update: (id, payload) => update('revenues', id, toRevenueEditItem(payload)),
        remove: (id) => removal.close('revenues', id),
      }}
      canErase={(item) => canEraseCommitment(item, today)}
      onErase={(id) => removal.erase('revenues', id)}
      emptyForm={() => createRevenueEmptyForm(monthKey)}
      toForm={(item) => createRevenueEditForm(item, monthKey)}
      fromForm={(form) => buildRevenuePayload(form, monthKey)}
      validate={(form) =>
        firstPending([
          [hasText(form.name), FORM_MESSAGES.name],
          moneyCheck(form.amount),
          [isOptionalDay(form.paymentDay), FORM_MESSAGES.day],
        ])
      }
      renderForm={(form, setForm) => <RevenueForm form={form} setForm={setForm} />}
      groups={GROUPS}
      summaryNote={t('group.note', { amount: formatBRL(total) })}
      summaryTotal={t('group.totalTile')}
      modalTone="receita"
      modalIcon={<CategoryGlyph category="receita" />}
      renderRow={(item) => {
        const days = current && item.paymentDay ? item.paymentDay - todayDay : null;
        return {
          group: item.received ? 'done' : 'pending',
          amount: Number(item.amount || 0),
          tile: <CategoryTile category="receita" />,
          subtitle: (
            <>
              {item.paymentDay ? t('row.payDay', { day: item.paymentDay }) : t('row.noDay')}
              {!item.received && days !== null && days >= 0 && days <= 7 ? (
                <span className="tags">
                  <DueTag days={days} tone="receita" />
                </span>
              ) : null}
            </>
          ),
          value: formatBRL(item.amount),
          trailing: (
            <PaidStatus
              variant="circle"
              paid={item.received}
              paidLabel={t('row.received')}
              todoLabel={t('row.markReceived')}
              name={item.name}
              onChange={(value) => setMonthRevenueReceived(item.id, value)}
            />
          ),
          extra: (
            <MonthAmountField
              item={item}
              monthAmount={item.amount}
              hasOverride={amounts[item.id] !== undefined}
              label={t('row.monthAmount', { month: formatMonthName(monthKey) })}
              restoreLabel={t('row.restoreAmount')}
              onMonthAmount={setMonthRevenueAmount}
            />
          ),
        };
      }}
    />
  );
}
