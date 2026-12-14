import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../../shared/domain/constants';
import type { CardBillItem, FixedExpense } from '../../../../shared/domain/types';
import { useActiveFixedExpenses } from '../../hooks/useActiveFixedExpenses';
import { useCardLabelMap, useCardList } from '../../../../shared/ui/crud/useCardList';
import { useMonthPaymentMap } from '../../../../shared/state/useMonthPaymentMap';
import { formatMoney } from '../../../../shared/lib/utils';
import { selectMonthFixedExpenseAmounts } from '../../../../shared/selectors/monthOverrideSelectors';
import { FixedExpenseForm, type FixedExpenseFormState } from './FixedExpenseForm';
import {
  buildFixedExpensePayload,
  createFixedExpenseEditForm,
  createFixedExpenseEmptyForm,
} from './fixedExpenseFormHelpers';
import { CrudSection } from '../../../../shared/ui/crud/CrudSection';
import { FixedExpenseRow } from './FixedExpenseRow';
import { FIXED_EXPENSE_LABELS } from './fixedExpenseSectionLabels';
import type {
  CrudSectionCommonProps,
  MonthPaidSectionProps,
} from '../../../../shared/ui/crud/types';
import { useMonthAmountInput } from '../../../../shared/ui/crud/useMonthAmountInput';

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
  const cards = useCardList(cardList);

  const cardLabelMap = useCardLabelMap(cards);

  const activeItems = useActiveFixedExpenses(items, currentMonthKey);
  const defaultCardId = cards[0]?.id || '';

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

  const {
    tempInputValues,
    handleMonthAmountChange,
    handleMonthAmountInput,
    handleMonthAmountBlur,
  } = useMonthAmountInput(onMonthFixedExpenseAmount);

  return (
    <CrudSection<FixedExpense, FixedExpenseFormState, FixedExpensePayload>
      className="expense-content-section"
      labels={fixedLabels}
      items={activeItems}
      actions={{ add: onAdd, update: onEdit, remove: onDelete }}
      emptyForm={() => createFixedExpenseEmptyForm(currentMonthKey, defaultCardId)}
      toForm={(item) => createFixedExpenseEditForm(item, currentMonthKey)}
      fromForm={(form) => buildFixedExpensePayload(form, cards)}
      validate={(form) => !!(form.name.trim() && form.amount !== '' && form.startMonth.trim())}
      renderForm={(form, setForm) => (
        <FixedExpenseForm form={form} setForm={setForm} cards={cards} />
      )}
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
