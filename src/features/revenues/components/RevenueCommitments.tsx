import { useMemo } from 'react';
import type { MonthViewRevenue } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { effectiveDay } from '../../../shared/lib/dates';
import { createFinanceId } from '../../../shared/lib/ids';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectMonthOverrides,
  selectMonthRevenueAmounts,
  selectMonthRevenues,
  selectRevenues,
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
  planRevenueEdit,
  revenueEditChanges,
  revenueHasPastMonths,
  revenueOverridesToMove,
} from './revenueEdit';
import type { EditScope, ScopeChoice } from '../../../shared/ui/crud/ScopeField';
import {
  buildRevenuePayload,
  createRevenueEditForm,
  createRevenueEmptyForm,
  toRevenueCreateItem,
} from './revenueFormHelpers';

type RevenuePayload = NonNullable<ReturnType<typeof buildRevenuePayload>> & {
  scope: EditScope;
};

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
  { id: 'confirm', title: t('group.confirm'), tile: t('group.confirm'), tone: 'soon' },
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
  const rawItems = useFinanceSelector(selectRevenues);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const { add, update, upsertMonthOverride, clearMonthOverride } = useFinanceActions();
  const removal = useUndoableRemoval();
  const { setMonthRevenueReceived, setMonthRevenueAmount } = useMonthOverridesActions();

  /** Pergunta "só este mês / daqui em diante" quando a edição mexeria em meses passados. */
  const scopeChoiceFor = (form: RevenueFormState): ScopeChoice | null => {
    const raw = form.editingId ? rawItems.find((item) => item.id === form.editingId) : undefined;
    if (!raw || !revenueHasPastMonths(raw, monthKey)) return null;
    const fields = buildRevenuePayload(form, monthKey);
    if (!fields || fields.startMonth !== raw.startMonth) return null;
    if ((raw.recurring !== false) !== fields.recurring) return null;
    const changes = revenueEditChanges(raw, fields);
    if (!changes.any) return null;
    return { month: formatMonthName(monthKey), monthOnlyAllowed: !changes.schedule };
  };

  /** Editar o valor de uma receita nunca reescreve meses passados (como nas fixas). */
  const applyEdit = (id: string, { scope, ...fields }: RevenuePayload) => {
    const raw = rawItems.find((item) => item.id === id);
    if (!raw) return;
    const plan = planRevenueEdit(raw, fields, monthKey, scope, createFinanceId('rev'));
    if (plan.kind === 'inPlace') {
      update('revenues', id, plan.patch);
      return;
    }
    if (plan.kind === 'monthOnly') {
      update('revenues', id, plan.patch);
      setMonthRevenueAmount(id, plan.amount);
      return;
    }
    update('revenues', id, plan.closeOld);
    add('revenues', plan.next);
    const { move, drop } = revenueOverridesToMove(monthOverrides, id, monthKey);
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
  const sorted = useMemo(
    () => [...items].sort((a, b) => (a.paymentDay ?? 1) - (b.paymentDay ?? 1)),
    [items]
  );
  const total = sorted.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const received = sorted
    .filter((item) => item.received)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const toConfirm = sorted
    .filter((item) => item.toConfirm)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const dayOf = (item: MonthViewRevenue) => effectiveDay(item.paymentDay, monthKey);

  return (
    <CommitmentList<MonthViewRevenue, RevenueFormState, RevenuePayload>
      labels={LABELS}
      items={sorted}
      autoCreate={autoCreate}
      total={
        toConfirm > 0
          ? t('section.totalConfirm', {
              amount: formatBRL(total),
              received: formatBRL(received),
              confirm: formatBRL(toConfirm),
            })
          : t('section.total', { amount: formatBRL(total), received: formatBRL(received) })
      }
      actions={{
        add: ({ scope: _scope, ...payload }) => add('revenues', toRevenueCreateItem(payload)),
        update: applyEdit,
        remove: (id) => removal.close('revenues', id),
      }}
      canErase={(item) => canEraseCommitment(item, today)}
      onErase={(id) => removal.erase('revenues', id)}
      emptyForm={() => createRevenueEmptyForm(monthKey)}
      toForm={(item) => createRevenueEditForm(item, monthKey)}
      fromForm={(form) => {
        const fields = buildRevenuePayload(form, monthKey);
        return fields ? { ...fields, scope: form.scope ?? 'forward' } : null;
      }}
      validate={(form) =>
        firstPending([
          [hasText(form.name), FORM_MESSAGES.name],
          moneyCheck(form.amount),
          [isOptionalDay(form.paymentDay), FORM_MESSAGES.day],
        ])
      }
      renderForm={(form, setForm) => (
        <RevenueForm form={form} setForm={setForm} scopeChoice={scopeChoiceFor(form)} />
      )}
      groups={GROUPS}
      summaryNote={t('group.note', { amount: formatBRL(total) })}
      summaryTotal={t('group.totalTile')}
      modalTone="receita"
      modalIcon={<CategoryGlyph category="receita" />}
      renderRow={(item) => {
        const day = dayOf(item);
        const days = current && day ? day - todayDay : null;
        return {
          group: item.received ? 'done' : item.toConfirm ? 'confirm' : 'pending',
          amount: Number(item.amount || 0),
          tile: <CategoryTile category="receita" />,
          subtitle: (
            <>
              {day ? t('row.payDay', { day }) : t('row.noDay')}
              {item.toConfirm ? (
                <span className="tags">
                  <span className="tag soon">{t('row.confirmTag')}</span>
                </span>
              ) : !item.received && days !== null && days >= 0 && days <= 7 ? (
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
              todoLabel={item.toConfirm ? t('row.confirm') : t('row.markReceived')}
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
