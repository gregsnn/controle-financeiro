import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import type { CardBillItem, VariableExpense } from '../../../../shared/domain/types';
import { formatMoney } from '../../../../shared/lib/utils';
import { ConfirmDelete } from '../../../../shared/ui/crud/ConfirmDelete';
import { EntityFormModal } from '../../../../shared/ui/crud/EntityFormModal';
import { useCardLabelMap, useCardList } from '../../../../shared/ui/crud/useCardList';
import { useEntityCrud } from '../../../../shared/ui/crud/useEntityCrud';
import { VariableExpenseForm } from './VariableExpenseForm';
import { VariableExpenseRow } from './VariableExpenseRow';
import { VariableQuickAdd } from './VariableQuickAdd';
import {
  buildVariableExpensePayload,
  emptyVariableExpenseForm,
  readVariableExpensePreferences,
  resolveDefaultCardId,
  saveVariableExpensePreferences,
  variableExpenseToForm,
  type VariableExpenseFormState,
  type VariableExpensePayload,
} from './variableExpenseForm';

interface VariableExpensesSectionProps {
  items: VariableExpense[];
  currentMonthKey: string;
  cardList?: CardBillItem[];
  onAdd: (payload: VariableExpensePayload) => void | Promise<void>;
  onEdit: (id: string, payload: VariableExpensePayload) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onTogglePaid: (id: string, paid: boolean) => void | Promise<void>;
}

const MODAL_LABELS = {
  create: { title: 'Nova despesa variável', submitLabel: 'Adicionar despesa' },
  edit: { title: 'Editar despesa variável', submitLabel: 'Salvar alterações' },
};

const TABLE_COLUMNS = ['Descrição', 'Categoria', 'Pagamento', 'Data', 'Valor', 'Status', 'Ações'];

export function VariableExpensesSection({
  items,
  currentMonthKey,
  cardList,
  onAdd,
  onEdit,
  onDelete,
  onTogglePaid,
}: VariableExpensesSectionProps) {
  const cards = useCardList(cardList);
  const cardLabelMap = useCardLabelMap(cards);
  const preferences = useMemo(() => readVariableExpensePreferences(), []);
  const defaultCardId = resolveDefaultCardId(cards, preferences);
  const newForm = () =>
    emptyVariableExpenseForm(currentMonthKey, defaultCardId, readVariableExpensePreferences());

  const crud = useEntityCrud<VariableExpense, VariableExpenseFormState, VariableExpensePayload>({
    actions: { add: onAdd, update: onEdit, remove: onDelete },
    emptyForm: newForm,
    toForm: variableExpenseToForm,
    fromForm: (form) => buildVariableExpensePayload(form, currentMonthKey),
    validate: (form) => form.name.trim() !== '',
    onSaved: saveVariableExpensePreferences,
  });

  const handleQuickAdd = async (name: string, amount: string) => {
    const payload = buildVariableExpensePayload({ ...newForm(), name, amount }, currentMonthKey);
    if (!payload || !payload.name) return false;
    await onAdd(payload);
    saveVariableExpensePreferences(payload);
    return true;
  };

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => String(b.date).localeCompare(String(a.date))),
    [items]
  );
  const total = sortedItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return (
    <>
      <section className="section expense-content-section variable-expenses-section">
        <div className="sec-header section-header--finflow">
          <div>
            <p className="sec-title">DESPESAS VARIÁVEIS</p>
            <p className="sec-description">
              {sortedItems.length} lançamento{sortedItems.length === 1 ? '' : 's'} -{' '}
              <span>{formatMoney(total)}</span>
            </p>
          </div>
          <div className="sec-actions">
            <button type="button" className="add-btn add-btn--primary" onClick={crud.openCreate}>
              <Plus size={13} strokeWidth={2.4} aria-hidden />
              Nova despesa variável
            </button>
          </div>
        </div>

        <div className="card rule-table-card">
          <VariableQuickAdd onSubmit={handleQuickAdd} />
          {sortedItems.length ? (
            <table>
              <thead>
                <tr>
                  {TABLE_COLUMNS.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedItems.map((item) => (
                  <VariableExpenseRow
                    key={item.id}
                    item={item}
                    cardLabelMap={cardLabelMap}
                    onTogglePaid={onTogglePaid}
                    onEdit={crud.openEdit}
                    onDelete={crud.openDelete}
                  />
                ))}
              </tbody>
            </table>
          ) : (
            <div className="rule-empty-state variable-expenses-empty">
              <p>Nenhuma despesa variável lançada ainda.</p>
              <span>Use descrição e valor para registrar um gasto pontual rapidamente.</span>
            </div>
          )}
        </div>
      </section>

      <ConfirmDelete
        item={crud.deleteTarget}
        title="Confirmar exclusão"
        message={(name) => `Tem certeza que deseja apagar a despesa variável "${name}"?`}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />

      <EntityFormModal
        open={crud.isOpen}
        mode={crud.mode}
        labels={MODAL_LABELS}
        onClose={crud.closeModal}
        onSubmit={crud.submit}
      >
        <VariableExpenseForm form={crud.form} setForm={crud.setForm} cards={cards} />
      </EntityFormModal>
    </>
  );
}
