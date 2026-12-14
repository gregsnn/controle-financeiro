import { useState } from 'react';
import type { CardBillItem } from '../../../shared/domain/types';
import {
  cycleBillMonth,
  isCardBillPaid,
  projectCardBill,
  selectCardCycle,
} from '../../../shared/selectors/cardCycle';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCardProjections,
  selectCards,
  selectFixedExpenses,
  selectInstallments,
  selectMonthOverrides,
  selectStoredCards,
  selectToday,
  selectVariableExpenses,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { EntityFormModal } from '../../../shared/ui/crud/EntityFormModal';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
} from '../../../shared/ui/crud/formValidation';
import { useEntityCrud } from '../../../shared/ui/crud/useEntityCrud';
import { Icon } from '../../../shared/ui/icons/Icon';
import { ConfirmModal } from '../../../shared/ui/modals';
import { useCardDeleteReasons } from '../hooks/useCardDeleteReasons';
import { t } from '../i18n';
import { CardBillCard } from './CardBillCard';
import { CardFormFields } from './CardFormFields';
import {
  applyCardEdit,
  buildCardPayload,
  cardToForm,
  createCard,
  createCardId,
  emptyCardForm,
  type CardFormPayload,
  type CardFormState,
} from './cardForm';
import './CardsScreen.css';

const MODAL_LABELS = {
  create: { title: t('modal.createTitle'), submitLabel: t('modal.createSubmit') },
  edit: { title: t('modal.editTitle'), submitLabel: t('modal.editSubmit') },
};

/** Cartões: a fatura de cada um no ciclo aberto, com fechamento e vencimento. */
export function CardsScreen() {
  const cards = useFinanceSelector(selectCards);
  // Gravação parte dos cartões como estão salvos: a cor do banco derivada é só de exibição.
  const storedCards = useFinanceSelector(selectStoredCards);
  const projections = useFinanceSelector(selectCardProjections);
  const today = useFinanceSelector(selectToday);
  const monthKey = useFinanceSelector(selectViewMonth);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const installments = useFinanceSelector(selectInstallments);
  const variableExpenses = useFinanceSelector(selectVariableExpenses);
  const fixedExpenses = useFinanceSelector(selectFixedExpenses);
  const { setCardBills } = useFinanceActions();
  const { setCardBillForMonth, setCardBillPaidForCycle } = useMonthOverridesActions();
  const [editingId, setEditingId] = useState<string | null>(null);
  const deleteReasons = useCardDeleteReasons({
    cardBills: cards,
    fixedExpenses,
    variableExpenses,
    installments,
    currentKey: today.slice(0, 7),
  });
  // O valor manual da fatura vive no mês do fechamento do ciclo que o cartão mostra.
  const billMonthOf = (card: CardBillItem) =>
    cycleBillMonth(selectCardCycle(card, monthKey, today));
  const billData = { fixedExpenses, variableExpenses, installments, monthOverrides };

  /**
   * Trocar o fechamento muda o ciclo mostrado e o mês em que a fatura informada vive:
   * o valor acompanha o ciclo, em vez de ficar preso no mês do fechamento antigo.
   */
  const saveCard = (previous: CardBillItem, next: CardBillItem) => {
    setCardBills(storedCards.map((card) => (card.id === previous.id ? next : card)));
    const from = billMonthOf(previous);
    const to = billMonthOf(next);
    if (from === to) return;
    const manual = projectCardBill(
      previous,
      selectCardCycle(previous, monthKey, today),
      billData
    ).manual;
    if (manual === null) return;
    setCardBillForMonth(previous.id, to, manual);
    setCardBillForMonth(previous.id, from, null);
  };

  const duplicateName = (name: string) => {
    const id = createCardId(name);
    return storedCards.some(
      (card) => card.id !== editingId && (card.id === id || createCardId(card.name ?? '') === id)
    );
  };

  const crud = useEntityCrud<CardBillItem, CardFormState, CardFormPayload>({
    actions: {
      add: (payload) => {
        const card = createCard(payload);
        setCardBills([...storedCards, card]);
        if (payload.initialBill !== null) {
          setCardBillForMonth(card.id, billMonthOf(card), payload.initialBill);
        }
      },
      update: (id, payload) => {
        const previous = storedCards.find((card) => card.id === id);
        if (previous) saveCard(previous, applyCardEdit(previous, payload));
      },
      remove: (id) => {
        const removed = storedCards.find((card) => card.id === id);
        setCardBills(storedCards.filter((card) => card.id !== id));
        if (removed) setCardBillForMonth(id, billMonthOf(removed), null);
      },
    },
    emptyForm: emptyCardForm,
    toForm: cardToForm,
    fromForm: buildCardPayload,
    validate: (form) =>
      firstPending([
        [hasText(form.name) && createCardId(form.name) !== '', FORM_MESSAGES.name],
        [!duplicateName(form.name), t('form.duplicate')],
        [isOptionalDay(form.dueDay), FORM_MESSAGES.day],
        [isOptionalDay(form.closingDay), FORM_MESSAGES.day],
      ]),
  });

  const openCreate = () => {
    setEditingId(null);
    crud.openCreate();
  };
  const openEdit = (card: CardBillItem) => {
    setEditingId(card.id);
    crud.openEdit(card);
  };

  const saveClosingDay = (cardId: string, closingDay: number) => {
    const previous = storedCards.find((card) => card.id === cardId);
    if (previous) saveCard(previous, { ...previous, closingDay });
  };

  return (
    <div className="cards-screen">
      <div className="pagehead">
        <div>
          <h2>{t('screen.title')}</h2>
          <p>{t('screen.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={openCreate}>
          <Icon name="plus" />
          {t('screen.add')}
        </button>
      </div>

      {projections.length === 0 ? (
        <div className="list cards-empty">
          <p className="empty">{t('screen.empty')}</p>
          <button type="button" className="list-add" onClick={openCreate}>
            <Icon name="plus" />
            {t('screen.emptyAction')}
          </button>
        </div>
      ) : (
        <div className="cards-grid">
          {projections.map((projection) => (
            <CardBillCard
              // Um ciclo novo remonta o card: o campo do valor não carrega o de outro mês.
              key={`${projection.card.id}-${cycleBillMonth(projection.cycle)}`}
              projection={projection}
              today={today}
              viewMonth={monthKey}
              paid={isCardBillPaid(monthOverrides, projection.card.id, projection.cycle)}
              closedPaid={
                projection.closed
                  ? isCardBillPaid(monthOverrides, projection.card.id, projection.closed.cycle)
                  : false
              }
              deleteReason={deleteReasons[projection.card.id]}
              onTogglePaid={(paid) =>
                setCardBillPaidForCycle(projection.card.id, projection.cycle, paid)
              }
              onToggleClosedPaid={(paid) => {
                if (projection.closed)
                  setCardBillPaidForCycle(projection.card.id, projection.closed.cycle, paid);
              }}
              onSaveClosingDay={(day) => saveClosingDay(projection.card.id, day)}
              onSetManual={(amount) =>
                setCardBillForMonth(projection.card.id, cycleBillMonth(projection.cycle), amount)
              }
              onEdit={() => openEdit(projection.card)}
              onDelete={() => crud.openDelete(projection.card)}
            />
          ))}
        </div>
      )}

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={MODAL_LABELS}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
        error={crud.error}
      >
        <CardFormFields mode={crud.mode} form={crud.form} setForm={crud.setForm} />
      </EntityFormModal>

      <ConfirmModal
        open={crud.deleteTarget !== null}
        title={t('delete.title', { name: crud.deleteTarget?.name ?? '' })}
        message={t('delete.message', { name: crud.deleteTarget?.name ?? '' })}
        confirmLabel={t('delete.confirm')}
        cancelLabel={t('delete.cancel')}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />
    </div>
  );
}
