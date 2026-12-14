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

/** Fixas do mês em Compromissos: valor do mês, "Marcar como pago" e CRUD. */
export function FixedCommitments() {
  const items = useFinanceSelector(selectMonthFixedExpenses);
  const rawItems = useFinanceSelector(selectFixedExpenses);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const monthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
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
      renderRow={(item) => ({
        tile: item.dueDay ?? '–',
        subtitle: (
          <>
            <span className="num">{formatBRL(item.amount)}</span>
            <span className="sr-only">
              , {item.dueDay ? t('fixed.due', { day: item.dueDay }) : t('fixed.noDue')}
            </span>
          </>
        ),
        trailing: (
          <PaidStatus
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
      })}
    />
  );
}
