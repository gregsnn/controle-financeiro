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
  /**
   * Gasto novo: sugere a categoria pelo nome, como o Anotar ("Farmácia" → Saúde), enquanto
   * a pessoa não escolher outra (TELAS-09 / USO-07).
   */
  suggestCategory?: (name: string) => string;
  /**
   * Corrigir um gasto (USO-15): o foco vai direto para o valor, o campo que mais se corrige;
   * o nome já está certo na maioria das vezes.
   */
  editing?: boolean;
}

const BASE_PAYMENT_OPTIONS = PAYMENT_METHODS.map((value) => ({
  value,
  label: PAYMENT_METHOD_LABELS[value],
}));

export function VariableExpenseForm({
  form,
  setForm,
  cards,
  suggestCategory,
  editing = false,
}: VariableExpenseFormProps) {
  const paymentOptions = withCurrentOption(BASE_PAYMENT_OPTIONS, form.paymentMethod);
  const update =
    (field: keyof VariableExpenseFormState) =>
    (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((prev) => ({ ...prev, [field]: event.target.value }));

  return (
    <>
      <div className="form-grid">
        <Input
          required
          label={t('form.description')}
          value={form.name}
          onChange={(event) => {
            const name = event.target.value;
            setForm((prev) =>
              suggestCategory && !prev.categoryChosen
                ? { ...prev, name, category: suggestCategory(name) }
                : { ...prev, name }
            );
          }}
          placeholder={t('form.descriptionPlaceholder')}
          autoFocus={!editing}
        />
        <MoneyInput
          required
          label={t('form.amount')}
          value={form.amount}
          onChange={(value) => setForm((prev) => ({ ...prev, amount: value }))}
          autoFocusTarget={editing}
        />
      </div>
      <div className="form-grid tri">
        <Input label={t('form.date')} type="date" value={form.date} onChange={update('date')} />
        <label className="field">
          <span>{t('form.category')}</span>
          <select
            value={form.category}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, category: event.target.value, categoryChosen: true }))
            }
          >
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
                card: e.target.value === 'cartao' && !prev.card ? (cards[0]?.id ?? '') : prev.card,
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
      {suggestCategory ? <p className="field-hint">{t('form.defaultsHint')}</p> : null}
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
      </div>
    </>
  );
}
