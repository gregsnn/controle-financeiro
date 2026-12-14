import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from '../../../../shared/domain/constants';
import type { CardBillItem } from '../../../../shared/domain/types';
import { applyMoneyMaskPreservingCaret } from '../../../../shared/lib/format/moneyInput';
import { normalizeCardName } from '../../../../shared/lib/i18n';
import { variableCategoryOptions, withCurrentOption } from '../../../../shared/ui/constants';
import { Input } from '../../../../shared/ui/inputs';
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
          label="Descrição"
          value={form.name}
          onChange={update('name')}
          placeholder="Mercado, farmácia, restaurante..."
          autoFocus
        />
        <Input
          label="Valor"
          type="text"
          value={form.amount}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, amount: applyMoneyMaskPreservingCaret(e.target) }))
          }
          inputMode="numeric"
          autoComplete="off"
          placeholder="0,00"
        />
      </div>
      <div className="form-grid tri">
        <Input label="Data" type="date" value={form.date} onChange={update('date')} />
        <label className="field">
          <span>Categoria</span>
          <select value={form.category} onChange={update('category')}>
            {variableCategoryOptions(form.category).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Pagamento</span>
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
            <span>Cartão</span>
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
          <span>Status</span>
          <select value={form.paid} onChange={update('paid')}>
            <option value="true">Pago</option>
            <option value="false">Pendente</option>
          </select>
        </label>
      </div>
    </>
  );
}
