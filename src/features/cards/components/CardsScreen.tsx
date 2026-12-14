import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { CardBillItem } from '../../../shared/domain/types';
import { cycleBillMonth, selectCardCycle } from '../../../shared/selectors/cardCycle';
import { buildBillPaymentMap } from '../../../shared/selectors/summarySelectors';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCardProjections,
  selectCards,
  selectFixedExpenses,
  selectMonthInstallments,
  selectMonthOverrides,
  selectMonthVariableExpenses,
  selectStoredCards,
  selectToday,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { EntityFormModal } from '../../../shared/ui/crud/EntityFormModal';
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
  const installments = useFinanceSelector(selectMonthInstallments);
  const variableExpenses = useFinanceSelector(selectMonthVariableExpenses);
  const fixedExpenses = useFinanceSelector(selectFixedExpenses);
  const { setCardBills } = useFinanceActions();
  const { setCardBillForMonth, toggleMonthPaid } = useMonthOverridesActions();
  const paidMap = useMemo(
    () => buildBillPaymentMap(monthOverrides, monthKey),
    [monthOverrides, monthKey]
  );
  const deleteReasons = useCardDeleteReasons({
    cardBills: cards,
    fixedExpenses,
    monthViewVariableExpenses: variableExpenses,
    monthViewInstallments: installments,
    currentKey: monthKey,
  });
  // A data de referência dos textos "fecha em N dias": hoje no mês corrente.
  const reference = monthKey === today.slice(0, 7) ? today : `${monthKey}-01`;
  // O valor manual da fatura vive no mês do fechamento do ciclo que o cartão mostra.
  const billMonthOf = (card: CardBillItem) =>
    cycleBillMonth(selectCardCycle(card, monthKey, today));

  const crud = useEntityCrud<CardBillItem, CardFormState, CardFormPayload>({
    actions: {
      add: (payload) => {
        const card = createCard(payload);
        setCardBills([...storedCards, card]);
        if (payload.initialBill !== null) {
          setCardBillForMonth(card.id, billMonthOf(card), payload.initialBill);
        }
      },
      update: (id, payload) =>
        setCardBills(
          storedCards.map((card) => (card.id === id ? applyCardEdit(card, payload) : card))
        ),
      remove: (id) => {
        const removed = storedCards.find((card) => card.id === id);
        setCardBills(storedCards.filter((card) => card.id !== id));
        if (removed) setCardBillForMonth(id, billMonthOf(removed), null);
      },
    },
    emptyForm: emptyCardForm,
    toForm: cardToForm,
    fromForm: buildCardPayload,
  });

  const saveClosingDay = (cardId: string, closingDay: number) =>
    setCardBills(storedCards.map((card) => (card.id === cardId ? { ...card, closingDay } : card)));

  return (
    <div className="cards-screen">
      <div className="pagehead">
        <div>
          <h2>{t('screen.title')}</h2>
          <p>{t('screen.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={crud.openCreate}>
          <Icon name="plus" />
          {t('screen.add')}
        </button>
      </div>

      {projections.length === 0 ? (
        <div className="list cards-empty">
          <p className="empty">{t('screen.empty')}</p>
          <button type="button" className="list-add" onClick={crud.openCreate}>
            <Icon name="plus" />
            {t('screen.emptyAction')}
          </button>
        </div>
      ) : (
        <div className="cards-grid">
          {projections.map((projection) => (
            <CardBillCard
              key={projection.card.id}
              projection={projection}
              today={reference}
              paid={paidMap[projection.card.id] === true}
              deleteReason={deleteReasons[projection.card.id]}
              onTogglePaid={(paid) =>
                toggleMonthPaid(OVERRIDE_TYPES.CARD_BILL_PAYMENT, projection.card.id, paid)
              }
              onSaveClosingDay={(day) => saveClosingDay(projection.card.id, day)}
              onSetManual={(amount) =>
                setCardBillForMonth(projection.card.id, cycleBillMonth(projection.cycle), amount)
              }
              onEdit={() => crud.openEdit(projection.card)}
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
