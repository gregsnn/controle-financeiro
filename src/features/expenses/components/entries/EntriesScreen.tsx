import { useMemo, useState } from 'react';
import type { VariableExpense } from '../../../../shared/domain/types';
import { toLocalDate } from '../../../../shared/lib/dates';
import { formatBRL } from '../../../../shared/lib/format/currency';
import {
  formatDayMonth,
  formatMonthName,
  formatWeekdayDate,
} from '../../../../shared/lib/format/intl';
import { initials, paymentLabel } from '../../../../shared/lib/format/labels';
import { normalizeCardName } from '../../../../shared/lib/i18n';
import { useFinanceActions, useFinanceSelector } from '../../../../shared/state/hooks';
import {
  selectCards,
  selectMonthVariableExpenses,
  selectToday,
  selectViewMonth,
  selectViewMonthMargin,
} from '../../../../shared/state/selectors';
import { EntityFormModal } from '../../../../shared/ui/crud/EntityFormModal';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isPositiveMoney,
} from '../../../../shared/ui/crud/formValidation';
import { useEntityCrud } from '../../../../shared/ui/crud/useEntityCrud';
import { useIsDesktop } from '../../../../shared/ui/hooks/useMediaQuery';
import { ExpandableRow } from '../../../../shared/ui/list/ExpandableRow';
import { showToast } from '../../../../shared/ui/Toast';
import { t } from '../../i18n';
import { VariableExpenseForm } from '../variable/VariableExpenseForm';
import {
  buildVariableExpensePayload,
  emptyVariableExpenseForm,
  readVariableExpensePreferences,
  resolveDefaultCardId,
  saveVariableExpensePreferences,
  variableExpenseToForm,
  type VariableExpenseFormState,
  type VariableExpensePayload,
} from '../variable/variableExpenseForm';
import { EntryDetail } from './EntryDetail';
import './EntriesScreen.css';

const MODAL_LABELS = {
  create: { title: t('entries.createTitle'), submitLabel: t('entries.createSubmit') },
  edit: { title: t('entries.editTitle'), submitLabel: t('entries.editSubmit') },
};

function dayTitle(date: string, today: string): string {
  const yesterday = toLocalDate(
    new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8)) - 1)
  );
  if (date === today) return t('entries.today', { date: formatDayMonth(date) });
  if (date === yesterday) return t('entries.yesterday', { date: formatDayMonth(date) });
  return formatWeekdayDate(date);
}

/** Lançamentos: gastos variáveis do mês agrupados por dia, com ações de 44 px. */
export function EntriesScreen() {
  const items = useFinanceSelector(selectMonthVariableExpenses);
  const cards = useFinanceSelector(selectCards);
  const monthKey = useFinanceSelector(selectViewMonth);
  const today = useFinanceSelector(selectToday);
  const margin = useFinanceSelector(selectViewMonthMargin);
  const { add, update, remove, restore } = useFinanceActions();
  const isDesktop = useIsDesktop();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const cardNames = useMemo(
    () => Object.fromEntries(cards.map((card) => [card.id, normalizeCardName(card.name)])),
    [cards]
  );
  const newForm = () =>
    emptyVariableExpenseForm(
      monthKey,
      resolveDefaultCardId(cards, readVariableExpensePreferences()),
      readVariableExpensePreferences()
    );
  const crud = useEntityCrud<VariableExpense, VariableExpenseFormState, VariableExpensePayload>({
    actions: {
      add: (payload) => add('variableExpenses', payload),
      update: (id, payload) => update('variableExpenses', id, payload),
      remove: (id) => remove('variableExpenses', id),
    },
    emptyForm: newForm,
    toForm: variableExpenseToForm,
    fromForm: (form) => buildVariableExpensePayload(form, monthKey),
    validate: (form) =>
      firstPending([
        [hasText(form.name), FORM_MESSAGES.description],
        [isPositiveMoney(form.amount), FORM_MESSAGES.amount],
        [form.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(form.date), FORM_MESSAGES.date],
      ]),
    onSaved: saveVariableExpensePreferences,
  });

  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))
      ),
    [items]
  );
  const groups = useMemo(() => {
    const byDay = new Map<string, VariableExpense[]>();
    sorted.forEach((item) => byDay.set(item.date, [...(byDay.get(item.date) ?? []), item]));
    return [...byDay.entries()];
  }, [sorted]);
  const total = sorted.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const biggestId = sorted.reduce<VariableExpense | null>(
    (best, item) => (!best || item.amount > best.amount ? item : best),
    null
  )?.id;
  const selected = sorted.find((item) => item.id === openId) ?? (isDesktop ? sorted[0] : null);

  const deleteItem = (item: VariableExpense) => {
    remove('variableExpenses', item.id);
    setConfirmId(null);
    setOpenId(null);
    showToast({
      text: t('entries.deleted'),
      action: { label: t('entries.undo'), onClick: () => restore('variableExpenses', item) },
    });
  };

  const actionsFor = (item: VariableExpense) =>
    confirmId === item.id ? (
      <>
        <p role="alert">
          {t('entries.confirmDelete', { name: item.name, amount: formatBRL(item.amount) })}
        </p>
        <button type="button" className="btn btn-danger" onClick={() => deleteItem(item)}>
          {t('entries.delete')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setConfirmId(null)}>
          {t('entries.keep')}
        </button>
      </>
    ) : (
      <>
        <button type="button" className="btn btn-ghost" onClick={() => crud.openEdit(item)}>
          {t('entries.edit')}
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setConfirmId(item.id)}>
          {t('entries.delete')}
        </button>
      </>
    );

  const month = formatMonthName(monthKey);
  const list = (
    <div className="entries-list">
      <div className="pagehead">
        <div>
          <h2>{t('entries.title')}</h2>
          <p className="num">
            {sorted.length === 1
              ? t('entries.summaryOne', { amount: formatBRL(total) })
              : t('entries.summary', { count: sorted.length, amount: formatBRL(total) })}
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={crud.openCreate}>
          {t('entries.new')}
        </button>
      </div>
      {groups.length === 0 ? (
        <div className="list entries-empty">
          <p className="empty">
            {t(isDesktop ? 'entries.emptyDesktop' : 'entries.empty', { month })}
          </p>
        </div>
      ) : null}
      {groups.map(([date, dayItems]) => {
        const dayTotal = dayItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        const plan = margin.perDayPlan;
        const above = plan !== null && dayTotal > plan;
        return (
          <section key={date} aria-label={dayTitle(date, today)}>
            <div className={`sec day${above ? ' above' : ''}`}>
              <h3>{dayTitle(date, today)}</h3>
              <span className="tot">
                {formatBRL(dayTotal)}
                {plan !== null ? (
                  <span className="of">{t('entries.ofPlan', { plan: formatBRL(plan) })}</span>
                ) : null}
              </span>
              {plan !== null ? (
                <span className="day-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (dayTotal / plan) * 100)}%` }} />
                </span>
              ) : null}
              {above && plan !== null ? (
                <span className="day-warn">
                  {t('entries.abovePlan', { amount: formatBRL(dayTotal - plan) })}
                </span>
              ) : null}
            </div>
            <div className="list">
              {dayItems.map((item) => (
                <ExpandableRow
                  key={item.id}
                  tile={initials(item.name).charAt(0)}
                  title={item.name}
                  subtitle={paymentLabel(item, cardNames)}
                  value={formatBRL(item.amount)}
                  expanded={!isDesktop && openId === item.id}
                  selected={isDesktop && selected?.id === item.id}
                  showMore={!isDesktop}
                  onToggle={() => {
                    setConfirmId(null);
                    setOpenId((current) => (current === item.id && !isDesktop ? null : item.id));
                  }}
                >
                  {isDesktop ? null : actionsFor(item)}
                </ExpandableRow>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );

  return (
    <div className={isDesktop ? 'split' : undefined}>
      {list}
      {isDesktop ? (
        <EntryDetail
          item={selected ?? null}
          cards={cards}
          cardNames={cardNames}
          free={margin.L}
          isBiggest={selected?.id === biggestId && sorted.length > 1}
          actions={selected ? actionsFor(selected) : null}
        />
      ) : null}

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={MODAL_LABELS}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
        error={crud.error}
      >
        <VariableExpenseForm form={crud.form} setForm={crud.setForm} cards={cards} />
      </EntityFormModal>
    </div>
  );
}
