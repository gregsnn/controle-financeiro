import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { CardBillItem, FixedExpense } from '../../../shared/domain/types';
import { useActiveFixedExpenses } from './useActiveFixedExpenses';
import { useCardList } from '../../../shared/hooks/useCardList';
import { useMonthPaymentMap } from '../../../shared/state/useMonthPaymentMap';
import { useI18n } from '../../../shared/lib/i18n';
import { formatMoney } from '../../../shared/lib/utils';
import { selectMonthFixedExpenseAmounts } from '../../../shared/selectors/monthOverrideSelectors';
import { FixedExpenseForm, type FixedExpenseFormState } from './FixedExpenseForm';
import { buildFixedExpensePayload } from './fixedExpenseFormHelpers';
import { FixedExpenseRow } from './FixedExpenseRow';
import { FIXED_EXPENSE_LABELS } from './fixedExpenseSectionLabels';
import { useFixedExpenseCrudState } from './useFixedExpenseCrudState';
import { CrudSection } from '../../../shared/crud/CrudSection';
import type { CrudSectionCommonProps, MonthPaidSectionProps } from '../../../shared/crud/types';
import { useMonthAmountInput } from '../../../shared/crud/useMonthAmountInput';

type FixedExpensePayload = {
  name: string;
  amount: number;
  dueDay: number | null;
  startMonth: string;
  paymentMethod: string;
  card: string | null;
  category: string;
};

type FixedExpensesSectionProps = CrudSectionCommonProps<FixedExpense, FixedExpensePayload> &
  MonthPaidSectionProps & {
    cardList?: CardBillItem[];
    onMonthFixedExpenseAmount?: (itemId: string, amount: number | null) => void;
  };

export function FixedExpensesSection({
  items,
  currentMonthKey,
  monthOverrides,
  onAdd,
  onEdit,
  onDelete,
  onTogglePaid,
  onMonthFixedExpenseAmount,
  cardList,
}: FixedExpensesSectionProps) {
  const { normalizeCardName } = useI18n();
  const cards = useCardList(cardList);

  const cardLabelMap = useMemo(
    () =>
      cards.reduce(
        (acc, card) => {
          acc[card.id] = normalizeCardName(card.name);
          return acc;
        },
        {} as Record<string, string>
      ),
    [cards, normalizeCardName]
  );

  const activeItems = useActiveFixedExpenses(items, currentMonthKey);
  const { form, setForm, canSubmit, openCreateForm, openEditForm, resetForm } =
    useFixedExpenseCrudState({
      currentMonthKey,
      defaultCardId: cards[0]?.id || '',
      onDelete,
    });

  const monthPaymentMap = useMonthPaymentMap(
    monthOverrides,
    currentMonthKey,
    OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT
  );
  const monthFixedExpenseAmounts = useMemo(
    () => selectMonthFixedExpenseAmounts(monthOverrides, currentMonthKey),
    [currentMonthKey, monthOverrides]
  );

  const fixedTotal = activeItems.reduce(
    (sum, item) => sum + Number(monthFixedExpenseAmounts[item.id] ?? item.amount ?? 0),
    0
  );
  const fixedLabels = useMemo(
    () => ({
      ...FIXED_EXPENSE_LABELS,
      description: `${activeItems.length} lançamento${activeItems.length === 1 ? '' : 's'} - ${formatMoney(fixedTotal)}`,
    }),
    [activeItems.length, fixedTotal]
  );

  const buildPayload = (currentForm: FixedExpenseFormState) =>
    buildFixedExpensePayload(currentForm, cards);

  const {
    tempInputValues,
    handleMonthAmountChange,
    handleMonthAmountInput,
    handleMonthAmountBlur,
  } = useMonthAmountInput(onMonthFixedExpenseAmount);

  return (
    <CrudSection
      className="expense-content-section"
      labels={fixedLabels}
      items={activeItems}
      form={form}
      canSubmit={canSubmit}
      resetForm={resetForm}
      openCreateForm={openCreateForm}
      openEditForm={openEditForm}
      buildPayload={buildPayload}
      onAdd={(payload) => onAdd(payload!)}
      onEdit={(id, payload) => onEdit(id, payload!)}
      onDelete={onDelete}
      renderForm={() => <FixedExpenseForm form={form} setForm={setForm} cards={cards} />}
      renderItem={(item, money, { openEdit, openDelete }) => {
        const hasOverride =
          monthFixedExpenseAmounts && monthFixedExpenseAmounts[item.id] !== undefined;

        return (
          <FixedExpenseRow
            key={item.id}
            item={item}
            money={money}
            displayAmount={hasOverride ? monthFixedExpenseAmounts[item.id] : item.amount}
            tempValue={tempInputValues[item.id]}
            hasOverride={hasOverride}
            isPaid={monthPaymentMap.get(item.id)?.paid === true}
            cardLabelMap={cardLabelMap}
            onMonthAmountInput={handleMonthAmountInput}
            onMonthAmountBlur={handleMonthAmountBlur}
            onMonthAmountChange={handleMonthAmountChange}
            onTogglePaid={onTogglePaid}
            onEdit={() => openEdit(item)}
            onDelete={() => openDelete(item)}
          />
        );
      }}
    />
  );
}
