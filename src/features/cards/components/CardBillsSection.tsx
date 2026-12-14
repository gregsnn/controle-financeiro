import { Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CardBillItem } from '../../../shared/domain/types';
import {
  applyMoneyMask,
  formatMoneyInput,
  parseMoneyInput,
} from '../../../shared/lib/format/moneyInput';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { ConfirmDelete } from '../../../shared/ui/crud/ConfirmDelete';
import { EntityFormModal } from '../../../shared/ui/crud/EntityFormModal';
import { useCardList } from '../../../shared/ui/crud/useCardList';
import { useEntityCrud } from '../../../shared/ui/crud/useEntityCrud';
import { BillCard } from './BillCard';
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
import { EmptyBillsState } from './EmptyBillsState';
import { t } from '../i18n';

interface CardBillsSectionProps {
  cardBills: Record<string, number>;
  onSetCardBill: (cardId: string, amount: number | null) => void;
  cardList?: CardBillItem[];
  onSetCardList?: (list: CardBillItem[]) => void;
  cardDeleteReasons?: Record<string, string>;
}

const MODAL_LABELS = {
  create: { title: t('modal.createTitle'), submitLabel: t('modal.createSubmit') },
  edit: { title: t('modal.editTitle'), submitLabel: t('modal.editSubmit') },
};

export function CardBillsSection({
  cardBills,
  onSetCardBill,
  cardList,
  onSetCardList,
  cardDeleteReasons,
}: CardBillsSectionProps) {
  const cards = useCardList(cardList);
  const canEditCards = Boolean(onSetCardList);

  const computedBillInputs = useMemo(
    () =>
      Object.fromEntries(
        cards.map((card) => [
          card.id,
          formatMoneyInput(cardBills?.[card.id], { hideNonPositive: true }),
        ])
      ),
    [cardBills, cards]
  );
  const [billInputs, setBillInputs] = useState(computedBillInputs);
  useEffect(() => {
    setBillInputs(computedBillInputs);
  }, [computedBillInputs]);

  const handleBillInputChange = (cardId: string, rawValue: string) => {
    const masked = applyMoneyMask(rawValue);
    setBillInputs((prev) => ({ ...prev, [cardId]: masked }));
    onSetCardBill(cardId, parseMoneyInput(masked, { allowZero: false }));
  };

  const crud = useEntityCrud<CardBillItem, CardFormState, CardFormPayload>({
    actions: {
      add: (payload) => {
        const card = createCard(payload);
        onSetCardList?.([...cards, card]);
        if (payload.initialBill !== null) onSetCardBill(card.id, payload.initialBill);
      },
      update: (id, payload) => {
        onSetCardList?.(
          cards.map((card) => (card.id === id ? applyCardEdit(card, payload) : card))
        );
      },
      remove: (id) => {
        onSetCardList?.(cards.filter((card) => card.id !== id));
        onSetCardBill(id, null);
      },
    },
    emptyForm: emptyCardForm,
    toForm: cardToForm,
    fromForm: buildCardPayload,
    validate: () => canEditCards,
  });

  return (
    <div className="month-nav">
      <div className="card-bill-panel">
        <div className="card-bill-panel-head">
          <p className="card-bill-title">Faturas do mês</p>
          {cards.length > 0 && canEditCards ? (
            <button type="button" className="card-bill-add-btn" onClick={crud.openCreate}>
              <Plus size={13} strokeWidth={2.4} aria-hidden />
              Novo cartão
            </button>
          ) : null}
        </div>

        {cards.length > 0 ? (
          <div className="card-bill-grid">
            {cards.map((card) => (
              <BillCard
                key={card.id}
                card={card}
                displayName={normalizeCardName(card.name)}
                value={billInputs?.[card.id] || ''}
                onChange={(value) => handleBillInputChange(card.id, value)}
                onDelete={() => canEditCards && crud.openDelete(card)}
                onEdit={() => crud.openEdit(card)}
                deleteReason={cardDeleteReasons?.[card.id]}
              />
            ))}
          </div>
        ) : (
          <EmptyBillsState canAdd={canEditCards} onAddCard={crud.openCreate} />
        )}
      </div>

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={MODAL_LABELS}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
      >
        <CardFormFields mode={crud.mode} form={crud.form} setForm={crud.setForm} />
      </EntityFormModal>

      <ConfirmDelete
        item={crud.deleteTarget}
        title={t('delete.title')}
        message={(name) => t('delete.message', { name })}
        confirmLabel={t('delete.confirm')}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />
    </div>
  );
}
