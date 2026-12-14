import type { MonthViewRevenue } from '../../../shared/domain/types';
import { useActiveRevenues } from '../hooks/useActiveRevenues';
import { formatMoney } from '../../../shared/lib/utils';
import { RevenueForm, type RevenueFormState } from './RevenueForm';
import { RevenueRow } from './RevenueRow';
import {
  buildRevenuePayload,
  createRevenueEditForm,
  createRevenueEmptyForm,
  toRevenueCreateItem,
  toRevenueEditItem,
} from './revenueFormHelpers';
import { REVENUE_LABELS } from './revenueSectionLabels';
import { CrudSection } from '../../../shared/ui/crud/CrudSection';
import type { CrudSectionCommonProps } from '../../../shared/ui/crud/types';
import { useRevenueMonthAmountInput } from '../../../shared/ui/crud/useRevenueMonthAmountInput';

type RevenuePayload = {
  name: string;
  amount: number;
  startMonth: string;
  paymentDay: number | null;
  recurring: boolean;
};
type RevenuesSectionProps = CrudSectionCommonProps<MonthViewRevenue, RevenuePayload> & {
  currentMonthKey: string;
  monthRevenueAmounts: Record<string, number>;
  onMonthRevenueAmount?: (itemId: string, amount: number | null) => void;
  onToggleReceived?: (itemId: string, received: boolean) => void;
};

export function RevenuesSection({
  items,
  currentMonthKey,
  monthRevenueAmounts,
  onAdd,
  onEdit,
  onDelete,
  onMonthRevenueAmount,
  onToggleReceived,
}: RevenuesSectionProps) {
  const activeItems = useActiveRevenues(items, currentMonthKey);
  const totalRevenue = activeItems.reduce((sum, item) => {
    const amount =
      monthRevenueAmounts && monthRevenueAmounts[item.id] !== undefined
        ? monthRevenueAmounts[item.id]
        : item.baseAmount;
    return sum + Number(amount || 0);
  }, 0);
  const receivedTotal = activeItems.reduce((sum, item) => {
    const amount =
      monthRevenueAmounts && monthRevenueAmounts[item.id] !== undefined
        ? monthRevenueAmounts[item.id]
        : item.baseAmount;
    return item.received === true ? sum + Number(amount || 0) : sum;
  }, 0);
  const pendingTotal = Math.max(0, totalRevenue - receivedTotal);

  const {
    tempInputValues,
    handleMonthAmountChange,
    handleMonthAmountInput,
    handleMonthAmountBlur,
  } = useRevenueMonthAmountInput(onMonthRevenueAmount);

  return (
    <CrudSection<MonthViewRevenue, RevenueFormState, RevenuePayload>
      className="revenues-section"
      labels={REVENUE_LABELS}
      items={activeItems}
      actions={{
        add: (payload) => onAdd(toRevenueCreateItem(payload)),
        update: (id, payload) => onEdit(id, toRevenueEditItem(payload)),
        remove: onDelete,
      }}
      emptyForm={() => createRevenueEmptyForm(currentMonthKey)}
      toForm={(item) => createRevenueEditForm(item, currentMonthKey)}
      fromForm={(form) => buildRevenuePayload(form, currentMonthKey)}
      validate={(form) => !!(form.name.trim() && form.amount !== '')}
      topContent={
        <section className="revenue-summary-row" aria-label="Resumo de receitas">
          <div className="mcard">
            <p className="mcard-label">TOTAL DO MES</p>
            <p className="mcard-val pos">{formatMoney(totalRevenue)}</p>
          </div>
          <div className="mcard">
            <p className="mcard-label">JA RECEBIDO</p>
            <p className="mcard-val">{formatMoney(receivedTotal)}</p>
          </div>
          <div className="mcard">
            <p className="mcard-label">A RECEBER</p>
            <p className="mcard-val info">{formatMoney(pendingTotal)}</p>
          </div>
        </section>
      }
      renderForm={(form, setForm) => <RevenueForm form={form} setForm={setForm} />}
      renderItem={(item, money, { openEdit, openDelete }) => {
        const hasOverride = monthRevenueAmounts && monthRevenueAmounts[item.id] !== undefined;

        return (
          <RevenueRow
            key={item.id}
            item={item}
            money={money}
            displayAmount={hasOverride ? monthRevenueAmounts[item.id] : item.baseAmount}
            tempValue={tempInputValues[item.id]}
            hasOverride={hasOverride}
            onMonthAmountInput={handleMonthAmountInput}
            onMonthAmountBlur={handleMonthAmountBlur}
            onMonthAmountChange={handleMonthAmountChange}
            onToggleReceived={() => onToggleReceived?.(item.id, item.received !== true)}
            onEdit={() => openEdit(item)}
            onDelete={() => openDelete(item)}
          />
        );
      }}
    />
  );
}
