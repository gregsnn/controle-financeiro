import type { MonthViewRevenue } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import { formatMoneyInput } from '../../../shared/lib/format/moneyInput';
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
import { CategoryGlyph, CategoryTile } from '../../../shared/ui/category/CategoryTile';
import { DueTag } from '../../../shared/ui/category/Tags';
import type { CommitmentEntry, CommitmentSource } from '../../../shared/ui/crud/CommitmentBoard';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  moneyCheck,
} from '../../../shared/ui/crud/formValidation';
import { MonthValueEditor } from '../../../shared/ui/crud/MonthValueEditor';
import { monthSavedText } from '../../../shared/ui/crud/monthSaved';
import type { EditScope, ScopeChoice } from '../../../shared/ui/crud/ScopeField';
import { SingleCommitmentBoard } from '../../../shared/ui/crud/SingleCommitmentBoard';
import { useCommitmentCrud } from '../../../shared/ui/crud/useCommitmentCrud';
import { DetailBody } from '../../../shared/ui/detail/DetailPanel';
import { showToast } from '../../../shared/ui/Toast';
import { t } from '../i18n';
import { REVENUE_SCOPE_LABELS, RevenueForm, type RevenueFormState } from './RevenueForm';
import {
  planRevenueEdit,
  revenueEditChanges,
  revenueHasPastMonths,
  revenueOverridesToMove,
} from './revenueEdit';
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
 * Receitas do mês para Contas do mês: a receber, a confirmar e recebidas, com o detalhe
 * (valor do mês salvo com Enter e "só este mês / daqui em diante", Recebi, Editar, Encerrar).
 */
export function useRevenueCommitments(): CommitmentSource {
  const items = useFinanceSelector(selectMonthRevenues);
  const amounts = useFinanceSelector(selectMonthRevenueAmounts);
  const monthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const current = monthKey === today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const month = formatMonthName(monthKey);
  const rawItems = useFinanceSelector(selectRevenues);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const { add, update, upsertMonthOverride, clearMonthOverride } = useFinanceActions();
  const removal = useUndoableRemoval();
  const { setMonthRevenueReceived, setMonthRevenueAmount } = useMonthOverridesActions();
  const rawOf = (item: MonthViewRevenue) => rawItems.find((raw) => raw.id === item.id) ?? item;

  /** Pergunta "só este mês / daqui em diante" quando a edição mexeria em meses passados. */
  const scopeChoiceFor = (form: RevenueFormState): ScopeChoice | null => {
    const raw = form.editingId ? rawItems.find((item) => item.id === form.editingId) : undefined;
    if (!raw || !revenueHasPastMonths(raw, monthKey)) return null;
    const fields = buildRevenuePayload(form, monthKey);
    if (!fields || fields.startMonth !== raw.startMonth) return null;
    if ((raw.recurring !== false) !== fields.recurring) return null;
    const changes = revenueEditChanges(raw, fields);
    if (!changes.any) return null;
    return { month, monthOnlyAllowed: !changes.schedule };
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

  /** USO-13 / DADOS-38: valor do mês salvo com Enter, no escopo escolhido. */
  const saveMonthValue = (item: MonthViewRevenue, amount: number, scope: EditScope) => {
    const raw = rawItems.find((entry) => entry.id === item.id);
    if (!raw) return;
    if (scope === 'month') {
      const base = Number(raw.baseAmount || 0);
      setMonthRevenueAmount(item.id, Math.abs(amount - base) < 0.005 ? null : amount);
    } else {
      if (amounts[item.id] !== undefined && !revenueHasPastMonths(raw, monthKey)) {
        setMonthRevenueAmount(item.id, null);
      }
      const fields = buildRevenuePayload(
        { ...createRevenueEditForm(raw, monthKey), amount: formatMoneyInput(amount) },
        monthKey
      );
      if (fields) applyEdit(item.id, { ...fields, scope: 'forward' });
    }
    showToast({ text: monthSavedText(item.name, amount, scope, month) });
  };

  const crud = useCommitmentCrud<MonthViewRevenue, RevenueFormState, RevenuePayload>({
    labels: LABELS,
    actions: {
      add: ({ scope: _scope, ...payload }) => add('revenues', toRevenueCreateItem(payload)),
      update: applyEdit,
      remove: (id) => removal.close('revenues', id),
    },
    onErase: (id) => removal.erase('revenues', id),
    emptyForm: () => createRevenueEmptyForm(monthKey),
    toForm: (item) => createRevenueEditForm(rawOf(item), monthKey),
    fromForm: (form) => {
      const fields = buildRevenuePayload(form, monthKey);
      return fields ? { ...fields, scope: form.scope ?? 'forward' } : null;
    },
    validate: (form) =>
      firstPending([
        [hasText(form.name), FORM_MESSAGES.name],
        moneyCheck(form.amount),
        [isOptionalDay(form.paymentDay), FORM_MESSAGES.day],
      ]),
    renderForm: (form, setForm) => (
      <RevenueForm form={form} setForm={setForm} scopeChoice={scopeChoiceFor(form)} />
    ),
    modalTone: 'receita',
    modalIcon: <CategoryGlyph category="receita" />,
  });

  const entries = items.map((item): CommitmentEntry => {
    const raw = rawOf(item);
    const day = effectiveDay(item.paymentDay, monthKey);
    const days = current && day ? day - todayDay : null;
    const amount = Number(item.amount || 0);
    const receive = (value: boolean) => setMonthRevenueReceived(item.id, value);
    return {
      id: item.id,
      kind: 'receitas',
      name: item.name,
      amount,
      flow: 'in',
      day,
      state: item.received ? 'done' : item.toConfirm ? 'confirm' : 'open',
      tone: 'receita',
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
      check: {
        paid: item.received,
        paidLabel: t('row.received'),
        todoLabel: item.toConfirm ? t('row.confirm') : t('row.markReceived'),
        onChange: receive,
      },
      detail: (
        <DetailBody
          kicker={day ? t('detail.kicker', { day }) : t('detail.kickerNoDay')}
          amount={`+ ${formatBRL(amount)}`}
          rows={[
            [
              t('detail.status'),
              item.received
                ? t('detail.statusReceived')
                : item.toConfirm
                  ? t('detail.statusConfirm')
                  : t('detail.statusOpen'),
            ],
            [
              t('detail.repeat'),
              raw.recurring === false ? t('detail.onlyMonth', { month }) : t('detail.everyMonth'),
            ],
          ]}
          actions={
            <>
              <button
                type="button"
                className={item.received ? 'btn btn-ghost' : 'btn btn-primary'}
                onClick={() => {
                  receive(!item.received);
                  if (!item.received) {
                    showToast({ text: t('detail.receiveDone', { name: item.name }) });
                  }
                }}
              >
                {item.received
                  ? t('detail.unreceive')
                  : t('detail.receive', { amount: formatBRL(amount) })}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => crud.openEdit(item)}>
                {t('row.edit')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => crud.askClose(item)}>
                {t('row.close')}
              </button>
              {canEraseCommitment(raw, today) ? (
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
        >
          <MonthValueEditor
            itemKey={`${item.id}-${monthKey}`}
            label={t('row.monthAmount', { month })}
            value={amount}
            base={Number(raw.baseAmount || 0)}
            hasOverride={amounts[item.id] !== undefined}
            scopeChoice={
              revenueHasPastMonths(raw, monthKey) ? { month, monthOnlyAllowed: true } : null
            }
            scopeLabels={REVENUE_SCOPE_LABELS}
            tone="receita"
            onSave={(value, scope) => saveMonthValue(item, value, scope)}
            onRestore={() => setMonthRevenueAmount(item.id, null)}
          />
        </DetailBody>
      ),
    };
  });

  return {
    kind: 'receitas',
    entries,
    addLabel: t('kind'),
    addButton: t('section.add'),
    empty: t('section.empty'),
    openCreate: crud.openCreate,
    modals: crud.modals,
  };
}

/** Só as receitas do mês, na grade de Contas do mês. */
export function RevenueCommitments({ focusId }: { focusId?: string }) {
  return <SingleCommitmentBoard source={useRevenueCommitments()} focusId={focusId} />;
}
