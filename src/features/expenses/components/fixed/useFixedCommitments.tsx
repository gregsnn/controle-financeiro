import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../../shared/domain/constants';
import type { MonthViewFixedExpense } from '../../../../shared/domain/types';
import { formatBRL } from '../../../../shared/lib/format/currency';
import { formatMonthName } from '../../../../shared/lib/format/intl';
import { paymentLabel, sentenceCase } from '../../../../shared/lib/format/labels';
import { formatMoneyInput } from '../../../../shared/lib/format/moneyInput';
import { effectiveDay } from '../../../../shared/lib/dates';
import { normalizeCardName } from '../../../../shared/lib/i18n';
import { createFinanceId } from '../../../../shared/lib/ids';
import { selectMonthFixedExpenseAmounts } from '../../../../shared/selectors/monthOverrideSelectors';
import { getExpenseCard } from '../../../../shared/selectors/summarySelectors';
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
import { CategoryTile } from '../../../../shared/ui/category/CategoryTile';
import { DueTag, PayTag } from '../../../../shared/ui/category/Tags';
import { CATEGORY_LABELS } from '../../../../shared/ui/constants';
import type {
  CommitmentEntry,
  CommitmentSource,
  CommitmentState,
} from '../../../../shared/ui/crud/CommitmentBoard';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  moneyCheck,
} from '../../../../shared/ui/crud/formValidation';
import { MonthValueEditor } from '../../../../shared/ui/crud/MonthValueEditor';
import { monthSavedText } from '../../../../shared/ui/crud/monthSaved';
import { useCommitmentCrud } from '../../../../shared/ui/crud/useCommitmentCrud';
import { DetailBody } from '../../../../shared/ui/detail/DetailPanel';
import { showToast } from '../../../../shared/ui/Toast';
import { t } from '../../i18n';
import {
  FIXED_SCOPE_LABELS,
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

/**
 * Fixas do mês para Contas do mês: cada uma vira uma linha (a pagar, paga ou no cartão) com o
 * detalhe (valor do mês com "só este mês / daqui em diante", Paguei, Editar, Encerrar).
 */
export function useFixedCommitments(): CommitmentSource {
  const items = useFinanceSelector(selectMonthFixedExpenses);
  const rawItems = useFinanceSelector(selectFixedExpenses);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const monthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const today = useFinanceSelector(selectToday);
  const current = monthKey === today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const month = formatMonthName(monthKey);
  const { add, update, upsertMonthOverride, clearMonthOverride } = useFinanceActions();
  const removal = useUndoableRemoval();
  const { toggleMonthPaid, setMonthFixedExpenseAmount } = useMonthOverridesActions();
  const overrides = useMemo(
    () => selectMonthFixedExpenseAmounts(monthOverrides, monthKey),
    [monthOverrides, monthKey]
  );
  const cardNames = useMemo(
    () => Object.fromEntries(cards.map((card) => [card.id, normalizeCardName(card.name)])),
    [cards]
  );
  const rawOf = (item: MonthViewFixedExpense) => rawItems.find((raw) => raw.id === item.id) ?? item;

  /** Pergunta "só este mês / daqui em diante" quando a edição mexeria em meses passados. */
  const scopeChoiceFor = (form: FixedExpenseFormState): FixedScopeChoice | null => {
    const raw = form.editingId ? rawItems.find((item) => item.id === form.editingId) : undefined;
    if (!raw || !fixedHasPastMonths(raw, monthKey)) return null;
    const fields = buildFixedExpensePayload(form, cards);
    if (!fields || fields.startMonth !== raw.startMonth) return null;
    const changes = fixedEditChanges(raw, fields);
    if (!changes.any) return null;
    return { month, monthOnlyAllowed: !changes.schedule };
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

  /** USO-13: valor do mês salvo com Enter, no escopo escolhido. */
  const saveMonthValue = (item: MonthViewFixedExpense, amount: number, scope: FixedEditScope) => {
    const raw = rawItems.find((entry) => entry.id === item.id);
    if (!raw) return;
    if (scope === 'month') {
      setMonthFixedExpenseAmount(
        item.id,
        Math.abs(amount - Number(raw.amount)) < 0.005 ? null : amount
      );
    } else {
      if (overrides[item.id] !== undefined && !fixedHasPastMonths(raw, monthKey)) {
        setMonthFixedExpenseAmount(item.id, null);
      }
      const fields = buildFixedExpensePayload(
        { ...createFixedExpenseEditForm(raw, monthKey), amount: formatMoneyInput(amount) },
        cards
      );
      if (fields) applyEdit(item.id, { ...fields, scope: 'forward' });
    }
    showToast({ text: monthSavedText(item.name, amount, scope, month) });
  };

  const crud = useCommitmentCrud<MonthViewFixedExpense, FixedExpenseFormState, FixedExpensePayload>(
    {
      labels: LABELS,
      actions: {
        add: ({ scope: _scope, ...payload }) => add('fixedExpenses', payload),
        update: applyEdit,
        remove: (id) => removal.close('fixedExpenses', id),
      },
      onErase: (id) => removal.erase('fixedExpenses', id),
      emptyForm: () => createFixedExpenseEmptyForm(monthKey, cards[0]?.id ?? ''),
      toForm: (item) => createFixedExpenseEditForm(rawOf(item), monthKey),
      fromForm: (form) => {
        const fields = buildFixedExpensePayload(form, cards);
        return fields ? { ...fields, scope: form.scope ?? 'forward' } : null;
      },
      validate: (form) =>
        firstPending([
          [hasText(form.name), FORM_MESSAGES.name],
          moneyCheck(form.amount),
          [isOptionalDay(form.dueDay), FORM_MESSAGES.day],
          [hasText(form.startMonth), FORM_MESSAGES.startMonth],
        ]),
      renderForm: (form, setForm) => (
        <FixedExpenseForm
          form={form}
          setForm={setForm}
          cards={cards}
          scopeChoice={scopeChoiceFor(form)}
        />
      ),
    }
  );

  const entries = items.map((item): CommitmentEntry => {
    const raw = rawOf(item);
    const cardId = getExpenseCard(item);
    const card = cardId ? (cards.find((entry) => entry.id === cardId) ?? null) : null;
    // DADOS-31: o dia 31 em fevereiro vence no último dia do mês, como no Hoje e na fatura.
    const day = effectiveDay(item.dueDay, monthKey);
    const days = current && day ? day - todayDay : null;
    const amount = Number(item.amount || 0);
    const state: CommitmentState = cardId
      ? 'card'
      : item.paid
        ? 'done'
        : days !== null && days < 0
          ? 'late'
          : 'open';
    const cardName = card ? normalizeCardName(card.name) : '';
    const status =
      state === 'card'
        ? t('fixed.statusCard')
        : state === 'done'
          ? t('fixed.statusPaid')
          : state === 'late'
            ? t('fixed.statusLate')
            : t('fixed.statusOpen');
    const pay = (paid: boolean) =>
      toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, item.id, paid);
    return {
      id: item.id,
      kind: 'fixas',
      name: item.name,
      amount,
      flow: 'out',
      day,
      state,
      card,
      tile: <CategoryTile category={item.category} />,
      subtitle:
        state === 'card' ? (
          t('fixed.onCard')
        ) : (
          <>
            {day ? t('fixed.dueShort', { day }) : t('fixed.noDue')}
            <span className="tags">
              {!item.paid && days !== null ? <DueTag days={days} /> : null}
              <PayTag item={item} cards={cards} />
            </span>
          </>
        ),
      check:
        state === 'card'
          ? undefined
          : {
              paid: item.paid,
              late: state === 'late',
              paidLabel: t('fixed.paid'),
              todoLabel: t('fixed.markPaid'),
              onChange: pay,
            },
      detail: (
        <DetailBody
          kicker={
            state === 'card'
              ? t('fixed.kickerCard', { card: cardName })
              : day
                ? t('fixed.kicker', { day })
                : t('fixed.kickerNoDue')
          }
          amount={formatBRL(amount)}
          rows={[
            [t('fixed.status'), status],
            [t('detail.payment'), paymentLabel(item, cardNames)],
            [t('detail.category'), sentenceCase(CATEGORY_LABELS[item.category] ?? item.category)],
          ]}
          actions={
            <>
              {state === 'card' ? null : (
                <button
                  type="button"
                  className={item.paid ? 'btn btn-ghost' : 'btn btn-primary'}
                  onClick={() => {
                    pay(!item.paid);
                    if (!item.paid) showToast({ text: t('fixed.payDone', { name: item.name }) });
                  }}
                >
                  {item.paid
                    ? t('fixed.unpayAction')
                    : t('fixed.payAction', { amount: formatBRL(amount) })}
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => crud.openEdit(item)}>
                {t('fixed.edit')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => crud.askClose(item)}>
                {t('fixed.close')}
              </button>
              {canEraseCommitment(raw, today) ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => crud.askErase(item)}
                >
                  {t('fixed.erase')}
                </button>
              ) : null}
            </>
          }
        >
          <MonthValueEditor
            itemKey={`${item.id}-${monthKey}`}
            label={t('fixed.monthAmount', { month })}
            value={amount}
            base={Number(raw.amount || 0)}
            hasOverride={overrides[item.id] !== undefined}
            scopeChoice={
              fixedHasPastMonths(raw, monthKey) ? { month, monthOnlyAllowed: true } : null
            }
            scopeLabels={FIXED_SCOPE_LABELS}
            onSave={(value, scope) => saveMonthValue(item, value, scope)}
            onRestore={() => setMonthFixedExpenseAmount(item.id, null)}
          />
        </DetailBody>
      ),
    };
  });

  return {
    kind: 'fixas',
    entries,
    addLabel: t('fixed.kind'),
    addButton: t('fixed.add'),
    empty: t('fixed.empty'),
    openCreate: crud.openCreate,
    modals: crud.modals,
  };
}
