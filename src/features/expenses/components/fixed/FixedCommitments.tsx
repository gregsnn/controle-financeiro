import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../../shared/domain/constants';
import type { MonthViewFixedExpense } from '../../../../shared/domain/types';
import { formatBRL } from '../../../../shared/lib/format/currency';
import { formatMonthName } from '../../../../shared/lib/format/intl';
import { selectMonthFixedExpenseAmounts } from '../../../../shared/selectors/monthOverrideSelectors';
import { useFinanceActions, useFinanceSelector } from '../../../../shared/state/hooks';
import {
  selectCards,
  selectFixedExpenses,
  selectMonthFixedExpenses,
  selectMonthOverrides,
  selectToday,
  selectViewMonth,
} from '../../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../../shared/state/useMonthOverridesActions';
import { CommitmentList } from '../../../../shared/ui/crud/CommitmentList';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  isPositiveMoney,
} from '../../../../shared/ui/crud/formValidation';
import { MonthAmountField } from '../../../../shared/ui/crud/MonthAmountField';
import { PaidStatus } from '../../../../shared/ui/crud/PaidStatus';
import type { CommitmentGroup } from '../../../../shared/ui/crud/CommitmentList';
import { CategoryTile } from '../../../../shared/ui/category/CategoryTile';
import { DueTag, PayTag } from '../../../../shared/ui/category/Tags';
import { getExpenseCard } from '../../../../shared/selectors/summarySelectors';
import { t } from '../../i18n';
import { FixedExpenseForm, type FixedExpenseFormState } from './FixedExpenseForm';
import {
  buildFixedExpensePayload,
  createFixedExpenseEditForm,
  createFixedExpenseEmptyForm,
} from './fixedExpenseFormHelpers';

type FixedExpensePayload = NonNullable<ReturnType<typeof buildFixedExpensePayload>>;

const LABELS = {
  title: t('fixed.title'),
  add: t('fixed.add'),
  empty: t('fixed.empty'),
  edit: t('fixed.edit'),
  close: t('fixed.close'),
  modal: {
    create: { title: t('fixed.createTitle'), submitLabel: t('fixed.createSubmit') },
    edit: { title: t('fixed.editTitle'), submitLabel: t('fixed.editSubmit') },
  },
  closeConfirm: {
    title: (name: string) => t('fixed.deleteTitle', { name }),
    message: (name: string) => t('fixed.deleteMessage', { name }),
    confirm: t('fixed.deleteConfirm'),
    cancel: t('fixed.deleteCancel'),
  },
};

const GROUPS_CURRENT: CommitmentGroup[] = [
  { id: 'late', title: t('group.late'), tile: t('group.late'), tone: 'late' },
  { id: 'soon', title: t('group.soon'), tile: t('group.soonTile'), tone: 'soon' },
  { id: 'card', title: t('group.card'), tile: t('group.cardTile'), tone: 'card' },
  { id: 'later', title: t('group.later'), tile: t('group.later'), tone: 'later' },
  { id: 'done', title: t('group.done'), tile: t('group.done'), tone: 'done' },
];

const GROUPS_OTHER: CommitmentGroup[] = [
  { id: 'later', title: t('group.toPay'), tile: t('group.toPay'), tone: 'later' },
  { id: 'card', title: t('group.card'), tile: t('group.cardTile'), tone: 'card' },
  { id: 'done', title: t('group.done'), tile: t('group.done'), tone: 'done' },
];

/**
 * Fixas do mês em Compromissos, agrupadas por urgência (atrasadas, próximos 7 dias, na
 * fatura, mais tarde, pagas), com o círculo de pago e o CRUD.
 */
export function FixedCommitments() {
  const items = useFinanceSelector(selectMonthFixedExpenses);
  const rawItems = useFinanceSelector(selectFixedExpenses);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const monthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const today = useFinanceSelector(selectToday);
  const current = monthKey === today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const daysUntil = (item: MonthViewFixedExpense) =>
    current && item.dueDay ? item.dueDay - todayDay : null;
  const groupOf = (item: MonthViewFixedExpense) => {
    if (getExpenseCard(item)) return 'card';
    if (item.paid) return 'done';
    const days = daysUntil(item);
    if (days === null) return 'later';
    if (days < 0) return 'late';
    if (days <= 7) return 'soon';
    return 'later';
  };
  const { add, update, remove } = useFinanceActions();
  const { toggleMonthPaid, setMonthFixedExpenseAmount } = useMonthOverridesActions();
  const overrides = useMemo(
    () => selectMonthFixedExpenseAmounts(monthOverrides, monthKey),
    [monthOverrides, monthKey]
  );
  const sorted = useMemo(
    () => [...items].sort((a, b) => (a.dueDay ?? 99) - (b.dueDay ?? 99)),
    [items]
  );
  const total = sorted.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const paidCount = sorted.filter((item) => item.paid).length;
  const rawOf = (item: MonthViewFixedExpense) => rawItems.find((raw) => raw.id === item.id) ?? item;

  return (
    <CommitmentList<MonthViewFixedExpense, FixedExpenseFormState, FixedExpensePayload>
      labels={LABELS}
      items={sorted}
      total={t('fixed.total', {
        amount: formatBRL(total),
        paid: paidCount,
        count: sorted.length,
      })}
      actions={{
        add: (payload) => add('fixedExpenses', payload),
        update: (id, payload) => update('fixedExpenses', id, payload),
        remove: (id) => remove('fixedExpenses', id),
      }}
      emptyForm={() => createFixedExpenseEmptyForm(monthKey, cards[0]?.id ?? '')}
      toForm={(item) => createFixedExpenseEditForm(rawOf(item), monthKey)}
      fromForm={(form) => buildFixedExpensePayload(form, cards)}
      validate={(form) =>
        firstPending([
          [hasText(form.name), FORM_MESSAGES.name],
          [isPositiveMoney(form.amount), FORM_MESSAGES.amount],
          [isOptionalDay(form.dueDay), FORM_MESSAGES.day],
          [hasText(form.startMonth), FORM_MESSAGES.startMonth],
        ])
      }
      renderForm={(form, setForm) => (
        <FixedExpenseForm form={form} setForm={setForm} cards={cards} />
      )}
      groups={current ? GROUPS_CURRENT : GROUPS_OTHER}
      summaryNote={t('group.note', { amount: formatBRL(total) })}
      summaryTotal={t('group.totalTile')}
      renderRow={(item) => {
        const group = groupOf(item);
        const onCard = group === 'card';
        const days = daysUntil(item);
        return {
          group,
          amount: Number(item.amount || 0),
          tile: <CategoryTile category={item.category} />,
          subtitle: (
            <>
              {onCard
                ? t('fixed.onCard')
                : item.dueDay
                  ? t('fixed.dueShort', { day: item.dueDay })
                  : t('fixed.noDue')}
              <span className="tags">
                {!onCard && !item.paid && days !== null ? <DueTag days={days} /> : null}
                <PayTag item={item} cards={cards} />
              </span>
            </>
          ),
          value: formatBRL(item.amount),
          trailing: onCard ? (
            <span className="card-note">{t('fixed.cardNote')}</span>
          ) : (
            <PaidStatus
              variant="circle"
              late={group === 'late'}
              paid={item.paid}
              paidLabel={t('fixed.paid')}
              todoLabel={t('fixed.markPaid')}
              name={item.name}
              onChange={(paid) =>
                toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, item.id, paid)
              }
            />
          ),
          extra: (
            <MonthAmountField
              item={rawOf(item)}
              monthAmount={item.amount}
              hasOverride={overrides[item.id] !== undefined}
              label={t('fixed.monthAmount', { month: formatMonthName(monthKey) })}
              restoreLabel={t('fixed.restoreAmount')}
              onMonthAmount={setMonthFixedExpenseAmount}
            />
          ),
        };
      }}
    />
  );
}
