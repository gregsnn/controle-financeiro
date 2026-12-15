import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../../shared/domain/constants';
import type { MonthViewFixedExpense } from '../../../../shared/domain/types';
import { formatBRL } from '../../../../shared/lib/format/currency';
import { formatMonthName } from '../../../../shared/lib/format/intl';
import { effectiveDay } from '../../../../shared/lib/dates';
import { createFinanceId } from '../../../../shared/lib/ids';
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
import {
  canEraseCommitment,
  useUndoableRemoval,
} from '../../../../shared/state/useUndoableRemoval';
import { CommitmentList } from '../../../../shared/ui/crud/CommitmentList';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  moneyCheck,
} from '../../../../shared/ui/crud/formValidation';
import { MonthAmountField } from '../../../../shared/ui/crud/MonthAmountField';
import { PaidStatus } from '../../../../shared/ui/crud/PaidStatus';
import type { CommitmentGroup } from '../../../../shared/ui/crud/CommitmentList';
import { CategoryTile } from '../../../../shared/ui/category/CategoryTile';
import { DueTag, PayTag } from '../../../../shared/ui/category/Tags';
import { getExpenseCard } from '../../../../shared/selectors/summarySelectors';
import { t } from '../../i18n';
import {
  FixedExpenseForm,
  type FixedExpenseFormState,
  type FixedScopeChoice,
} from './FixedExpenseForm';
import {
  buildFixedExpensePayload,
  createFixedExpenseEditForm,
  createFixedExpenseEmptyForm,
} from './fixedExpenseFormHelpers';
import {
  fixedEditChanges,
  fixedHasPastMonths,
  overridesToMove,
  planFixedEdit,
  type FixedEditScope,
} from './fixedEdit';

type FixedExpensePayload = NonNullable<ReturnType<typeof buildFixedExpensePayload>> & {
  scope: FixedEditScope;
};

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
  closed: (name: string) => t('fixed.closed', { name }),
  undo: t('fixed.undo'),
  erase: {
    action: t('fixed.erase'),
    title: (name: string) => t('fixed.eraseTitle', { name }),
    message: (name: string) => t('fixed.eraseMessage', { name }),
    confirm: t('fixed.eraseConfirm'),
    cancel: t('fixed.deleteCancel'),
    done: (name: string) => t('fixed.erased', { name }),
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
export function FixedCommitments({ focusId }: { focusId?: string }) {
  const items = useFinanceSelector(selectMonthFixedExpenses);
  const rawItems = useFinanceSelector(selectFixedExpenses);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const monthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const today = useFinanceSelector(selectToday);
  const current = monthKey === today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  // DADOS-31: o dia 31 em fevereiro vence no último dia do mês, como no Hoje e na fatura.
  const dueOf = (item: MonthViewFixedExpense) => effectiveDay(item.dueDay, monthKey);
  const daysUntil = (item: MonthViewFixedExpense) => {
    const day = dueOf(item);
    return current && day ? day - todayDay : null;
  };
  const groupOf = (item: MonthViewFixedExpense) => {
    if (getExpenseCard(item)) return 'card';
    if (item.paid) return 'done';
    const days = daysUntil(item);
    if (days === null) return 'later';
    if (days < 0) return 'late';
    if (days <= 7) return 'soon';
    return 'later';
  };
  const { add, update, upsertMonthOverride, clearMonthOverride } = useFinanceActions();
  const removal = useUndoableRemoval();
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

  /** Pergunta "só este mês / daqui em diante" quando a edição mexeria em meses passados. */
  const scopeChoiceFor = (form: FixedExpenseFormState): FixedScopeChoice | null => {
    const raw = form.editingId ? rawItems.find((item) => item.id === form.editingId) : undefined;
    if (!raw || !fixedHasPastMonths(raw, monthKey)) return null;
    const fields = buildFixedExpensePayload(form, cards);
    if (!fields || fields.startMonth !== raw.startMonth) return null;
    const changes = fixedEditChanges(raw, fields);
    if (!changes.any) return null;
    return { month: formatMonthName(monthKey), monthOnlyAllowed: !changes.schedule };
  };

  /** DADOS-14: editar nunca reescreve meses passados. */
  const applyEdit = (id: string, { scope, ...fields }: FixedExpensePayload) => {
    const raw = rawItems.find((item) => item.id === id);
    if (!raw) return;
    const plan = planFixedEdit(raw, fields, monthKey, scope, createFinanceId('fixed'));
    if (plan.kind === 'inPlace') {
      update('fixedExpenses', id, plan.patch);
      return;
    }
    if (plan.kind === 'monthOnly') {
      update('fixedExpenses', id, plan.patch);
      setMonthFixedExpenseAmount(id, plan.amount);
      return;
    }
    update('fixedExpenses', id, plan.closeOld);
    add('fixedExpenses', plan.next);
    const { move, drop } = overridesToMove(monthOverrides, id, monthKey);
    move.forEach((item) =>
      upsertMonthOverride({
        type: item.type,
        itemId: plan.next.id,
        monthKey: item.monthKey,
        amount: item.amount,
        paid: item.paid,
        name: item.name,
        hidden: item.hidden,
      })
    );
    drop.forEach((item) =>
      clearMonthOverride({ type: item.type, itemId: id, monthKey: item.monthKey })
    );
  };

  return (
    <CommitmentList<MonthViewFixedExpense, FixedExpenseFormState, FixedExpensePayload>
      labels={LABELS}
      items={sorted}
      focusId={focusId}
      total={t('fixed.total', {
        amount: formatBRL(total),
        paid: paidCount,
        count: sorted.length,
      })}
      actions={{
        add: ({ scope: _scope, ...payload }) => add('fixedExpenses', payload),
        update: applyEdit,
        remove: (id) => removal.close('fixedExpenses', id),
      }}
      canErase={(item) => canEraseCommitment(rawOf(item), today)}
      onErase={(id) => removal.erase('fixedExpenses', id)}
      emptyForm={() => createFixedExpenseEmptyForm(monthKey, cards[0]?.id ?? '')}
      toForm={(item) => createFixedExpenseEditForm(rawOf(item), monthKey)}
      fromForm={(form) => {
        const fields = buildFixedExpensePayload(form, cards);
        return fields ? { ...fields, scope: form.scope ?? 'forward' } : null;
      }}
      validate={(form) =>
        firstPending([
          [hasText(form.name), FORM_MESSAGES.name],
          moneyCheck(form.amount),
          [isOptionalDay(form.dueDay), FORM_MESSAGES.day],
          [hasText(form.startMonth), FORM_MESSAGES.startMonth],
        ])
      }
      renderForm={(form, setForm) => (
        <FixedExpenseForm
          form={form}
          setForm={setForm}
          cards={cards}
          scopeChoice={scopeChoiceFor(form)}
        />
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
                : dueOf(item)
                  ? t('fixed.dueShort', { day: dueOf(item) ?? 0 })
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
