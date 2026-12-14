import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { CardBillItem, InstallmentItem } from '../../../shared/domain/types';
import { useCardLabelMap, useCardList } from '../../../shared/ui/crud/useCardList';
import { useMonthPaymentMap } from '../../../shared/state/useMonthPaymentMap';
import { formatMoney } from '../../../shared/lib/utils';
import { InstallmentForm, type InstallmentFormState } from './InstallmentForm';
import {
  buildInstallmentPayload,
  createInstallmentEditForm,
  createInstallmentEmptyForm,
} from './installmentFormHelpers';
import { INSTALLMENT_LABELS } from './installmentSectionLabels';
import { ConfirmDelete } from '../../../shared/ui/crud/ConfirmDelete';
import { EntityFormModal } from '../../../shared/ui/crud/EntityFormModal';
import { InstallmentCard } from './InstallmentCard';
import { progressOf, remainingAmountOf, totalAmountOf } from './installmentMath';
import type { CrudSectionCommonProps, MonthPaidSectionProps } from '../../../shared/ui/crud/types';
import { useEntityCrud } from '../../../shared/ui/crud/useEntityCrud';

type InstallmentPayload = {
  name: string;
  installmentValue: number;
  totalInstallments: number;
  startMonth: string;
  card: string;
};

type InstallmentsSectionProps = CrudSectionCommonProps<InstallmentItem, InstallmentPayload> &
  MonthPaidSectionProps & {
    cardList?: CardBillItem[];
  };

type InstallmentViewMode = 'recent' | 'nearEnd' | 'monthlyValue' | 'totalValue' | 'remainingValue';

const INSTALLMENT_VIEW_MODES: Array<{ id: InstallmentViewMode; label: string }> = [
  { id: 'recent', label: 'Recentes' },
  { id: 'nearEnd', label: 'Perto de quitar' },
  { id: 'monthlyValue', label: 'Maior parcela' },
  { id: 'totalValue', label: 'Maior total' },
  { id: 'remainingValue', label: 'Menor restante' },
];

export function InstallmentsSection({
  items,
  currentMonthKey,
  monthOverrides,
  onAdd,
  onEdit,
  onDelete,
  onTogglePaid,
  cardList,
}: InstallmentsSectionProps) {
  const [viewMode, setViewMode] = useState<InstallmentViewMode>('recent');
  const cards = useCardList(cardList);
  const cardLabelMap = useCardLabelMap(cards);

  const defaultCardId = cards[0]?.id || '';
  const crud = useEntityCrud<InstallmentItem, InstallmentFormState, InstallmentPayload>({
    actions: { add: onAdd, update: onEdit, remove: onDelete },
    emptyForm: () => createInstallmentEmptyForm(defaultCardId),
    toForm: createInstallmentEditForm,
    fromForm: buildInstallmentPayload,
    validate: (form) =>
      !!(
        form.name.trim() &&
        form.installmentValue !== '' &&
        form.totalInstallments !== '' &&
        form.startMonth.trim()
      ),
  });

  const monthPaymentMap = useMonthPaymentMap(
    monthOverrides,
    currentMonthKey,
    OVERRIDE_TYPES.INSTALLMENT_PAYMENT
  );

  const sortedItems = useMemo(() => {
    const viewItems =
      viewMode === 'nearEnd' ? items.filter((item) => progressOf(item) >= 75) : items;

    return [...viewItems].sort((a, b) => {
      if (viewMode === 'totalValue') return totalAmountOf(b) - totalAmountOf(a);
      if (viewMode === 'remainingValue') return remainingAmountOf(a) - remainingAmountOf(b);
      if (viewMode === 'nearEnd') return progressOf(b) - progressOf(a);
      if (viewMode === 'recent') return items.indexOf(b) - items.indexOf(a);
      return Number(b.installmentValue || 0) - Number(a.installmentValue || 0);
    });
  }, [items, viewMode]);
  const totalAllMonth = items.reduce((sum, item) => sum + Number(item.installmentValue || 0), 0);

  return (
    <>
      <section className="section installments-section">
        <div className="sec-header section-header--finflow">
          <div>
            <p className="sec-title">{INSTALLMENT_LABELS.title}</p>
            <p className="sec-description">
              {items.length} ativo{items.length === 1 ? '' : 's'} -{' '}
              <span>{formatMoney(totalAllMonth)}/mês</span>
            </p>
          </div>
          <div className="sec-actions">
            <button type="button" className="add-btn add-btn--primary" onClick={crud.openCreate}>
              <Plus size={13} strokeWidth={2.4} aria-hidden />
              {INSTALLMENT_LABELS.addLabel.replace(/^\+\s*/, '')}
            </button>
          </div>
        </div>

        {items.length ? (
          <div className="installment-filter-bar" aria-label="Filtros de parcelamentos">
            {INSTALLMENT_VIEW_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={viewMode === mode.id ? 'active' : ''}
                onClick={() => setViewMode(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        ) : null}

        {sortedItems.length ? (
          <div className="installment-card-list">
            {sortedItems.map((item) => (
              <InstallmentCard
                key={item.id}
                item={item}
                paid={monthPaymentMap.get(item.id)?.paid === true}
                cardLabel={cardLabelMap[item.card] || item.card || 'Sem cartão'}
                onTogglePaid={onTogglePaid}
                onEdit={crud.openEdit}
                onDelete={crud.openDelete}
              />
            ))}
          </div>
        ) : (
          <div className="installments-empty">
            <p>{items.length ? 'Nenhum parcelamento neste filtro' : 'Nenhum parcelamento ativo'}</p>
            <span>
              {items.length
                ? 'Troque o filtro para ver outros parcelamentos.'
                : 'Compras parceladas aparecem aqui quando houver impacto neste mês.'}
            </span>
          </div>
        )}
      </section>

      <ConfirmDelete
        item={crud.deleteTarget}
        title={INSTALLMENT_LABELS.delete.title}
        message={INSTALLMENT_LABELS.delete.message}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={INSTALLMENT_LABELS.modal}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
      >
        <InstallmentForm form={crud.form} setForm={crud.setForm} cards={cards} />
      </EntityFormModal>
    </>
  );
}
