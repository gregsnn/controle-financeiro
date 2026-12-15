import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '../../../../shared/domain/constants';
import type { CardBillItem } from '../../../../shared/domain/types';
import { MoneyInput } from '../../../../shared/ui/inputs/MoneyInput';
import { normalizeCardName } from '../../../../shared/lib/i18n';
import { variableCategoryOptions, withCurrentOption } from '../../../../shared/ui/constants';
import { Input } from '../../../../shared/ui/inputs';
import { t } from '../../i18n';
import type { VariableExpenseFormState } from './variableExpenseForm';

interface VariableExpenseFormProps {
  form: VariableExpenseFormState;
  setForm: Dispatch<SetStateAction<VariableExpenseFormState>>;
  cards: CardBillItem[];
}

const BASE_PAYMENT_OPTIONS = PAYMENT_METHODS.map((value) => ({
  value,
  label: PAYMENT_METHOD_LABELS[value],
}));

export function VariableExpenseForm({ form, setForm, cards }: VariableExpenseFormProps) {
  const paymentOptions = withCurrentOption(BASE_PAYMENT_OPTIONS, form.paymentMethod);
  const update =
    (field: keyof VariableExpenseFormState) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((prev) => ({ ...prev, [field]: event.target.value }));

  return (
    <>
      <div className="form-grid">
        <Input
          label={t('form.description')}
          value={form.name}
          onChange={update('name')}
          placeholder={t('form.descriptionPlaceholder')}
          autoFocus
        />
        <MoneyInput
          label={t('form.amount')}
          value={form.amount}
          onChange={(value) => setForm((prev) => ({ ...prev, amount: value }))}
        />
      </div>
      <div className="form-grid tri">
        <Input label={t('form.date')} type="date" value={form.date} onChange={update('date')} />
        <label className="field">
          <span>{t('form.category')}</span>
          <select value={form.category} onChange={update('category')}>
            {variableCategoryOptions(form.category).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('form.payment')}</span>
          <select
            value={form.paymentMethod}
            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
              setForm((prev) => ({
                ...prev,
                paymentMethod: e.target.value,
                // Cartão começa pendente; ao sair do cartão volta a pago (Pix/débito já saíram).
                paid:
                  e.target.value === 'cartao'
                    ? 'false'
                    : prev.paymentMethod === 'cartao'
                      ? 'true'
                      : prev.paid,
              }))
            }
          >
            {paymentOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="form-grid">
        {form.paymentMethod === 'cartao' ? (
          <label className="field">
            <span>{t('form.card')}</span>
            <select value={form.card} onChange={update('card')}>
              {cards.map((card) => (
                <option key={card.id} value={card.id}>
                  {normalizeCardName(card.name)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span>{t('form.status')}</span>
          <select value={form.paid} onChange={update('paid')}>
            <option value="true">{t('form.paid')}</option>
            <option value="false">{t('form.toPay')}</option>
          </select>
        </label>
      </div>
    </>
  );
}
