import {
  useId,
  type ChangeEvent,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from 'react';
import { formatMonthName } from '../../../shared/lib/format/intl';
import {
  applyMoneyMaskPreservingCaret,
  formatMoneyOnBlur,
  moneyProblem,
} from '../../../shared/lib/format/moneyInput';
import { FORM_MESSAGES } from '../../../shared/ui/crud/formValidation';
import { Input } from '../../../shared/ui/inputs';
import { t } from '../i18n';

export type RevenueFormState = {
  name: string;
  amount: string;
  startMonth: string;
  paymentDay: string;
  recurring: boolean;
};

interface RevenueFormProps {
  form: RevenueFormState;
  setForm: Dispatch<SetStateAction<RevenueFormState>>;
}

/** Nova receita: valor grande no topo verde, nome, dia e "Todo mês / Só {mês}". */
export function RevenueForm({ form, setForm }: RevenueFormProps) {
  const month = form.startMonth ? formatMonthName(form.startMonth) : '';
  const day = Number(form.paymentDay);
  const hasDay = Number.isInteger(day) && day >= 1 && day <= 31;
  const hint = form.recurring
    ? hasDay
      ? t('form.hintRecurringDay', { day })
      : t('form.hintRecurring')
    : hasDay
      ? t('form.hintOnceDay', { month, day })
      : t('form.hintOnce', { month });
  const choose = (recurring: boolean) => setForm((prev) => ({ ...prev, recurring }));
  const repeatId = useId();
  const amountId = useId();
  // Setas trocam a opção e levam o foco junto (padrão de radiogroup).
  const onArrows = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const next = !form.recurring;
    choose(next);
    const radios = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios[next ? 0 : 1]?.focus();
  };

  const amountProblem = moneyProblem(form.amount);
  const amountWarning =
    amountProblem === 'negative'
      ? FORM_MESSAGES.amountNegative
      : amountProblem === 'tooLarge'
        ? FORM_MESSAGES.amountTooLarge
        : null;
  return (
    <>
      <div className="field modal-hero">
        <label htmlFor={amountId}>{t('form.amount')}</label>
        <span className="hero-input">
          <b aria-hidden="true">R$</b>
          <input
            type="text"
            value={form.amount}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setForm((prev) => ({ ...prev, amount: applyMoneyMaskPreservingCaret(e.target) }))
            }
            onBlur={() => setForm((prev) => ({ ...prev, amount: formatMoneyOnBlur(prev.amount) }))}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            id={amountId}
            aria-invalid={amountWarning ? true : undefined}
            aria-describedby={amountWarning ? `${amountId}-warn` : undefined}
            data-autofocus
          />
        </span>
        {amountWarning ? (
          <small className="field-warn" id={`${amountId}-warn`} role="alert">
            {amountWarning}
          </small>
        ) : null}
      </div>
      <Input
        label={t('form.name')}
        value={form.name}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          setForm((prev) => ({ ...prev, name: e.target.value }))
        }
        placeholder={t('form.namePlaceholder')}
      />
      <Input
        label={t('form.day')}
        type="number"
        min="1"
        max="31"
        value={form.paymentDay}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          setForm((prev) => ({ ...prev, paymentDay: e.target.value }))
        }
        placeholder={t('form.dayPlaceholder')}
      />
      <div className="field">
        <span id={repeatId}>{t('form.repeat')}</span>
        <div
          className="segmented receita"
          role="radiogroup"
          aria-labelledby={repeatId}
          onKeyDown={onArrows}
        >
          <button
            type="button"
            role="radio"
            aria-checked={form.recurring}
            tabIndex={form.recurring ? 0 : -1}
            onClick={() => choose(true)}
          >
            {t('form.everyMonth')}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!form.recurring}
            tabIndex={form.recurring ? -1 : 0}
            onClick={() => choose(false)}
          >
            {t('form.onlyMonth', { month })}
          </button>
        </div>
        <p className="field-hint">{hint}</p>
      </div>
    </>
  );
}
