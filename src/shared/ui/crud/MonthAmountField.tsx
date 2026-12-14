import { formatMoneyInput } from '../../lib/format/moneyInput';
import { useMonthAmountInput } from './useMonthAmountInput';

interface MonthAmountFieldProps {
  item: { id: string; amount?: number; baseAmount?: number };
  /** Valor exibido no mês (com override, se houver). */
  monthAmount: number;
  hasOverride: boolean;
  label: string;
  restoreLabel: string;
  onMonthAmount: (itemId: string, amount: number | null) => void;
}

/** Valor só deste mês (override), com volta ao valor de sempre. */
export function MonthAmountField({
  item,
  monthAmount,
  hasOverride,
  label,
  restoreLabel,
  onMonthAmount,
}: MonthAmountFieldProps) {
  const {
    tempInputValues,
    handleMonthAmountInput,
    handleMonthAmountBlur,
    handleMonthAmountChange,
  } = useMonthAmountInput(onMonthAmount);
  const value = tempInputValues[item.id] ?? formatMoneyInput(monthAmount);

  return (
    <div className="month-amount">
      <label className="field">
        <span>{label}</span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => handleMonthAmountInput(item.id, event.target)}
          onBlur={() => handleMonthAmountBlur(item)}
        />
      </label>
      {hasOverride ? (
        <button
          type="button"
          className="btn btn-text"
          onClick={() => handleMonthAmountChange(item.id, null)}
        >
          {restoreLabel}
        </button>
      ) : null}
    </div>
  );
}
