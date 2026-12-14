import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { DEFAULT_CARD_ID } from '../../../shared/domain/constants';
import type { CardBillItem } from '../../../shared/domain/types';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { applyMoneyMaskPreservingCaret } from '../../../shared/lib/format/moneyInput';
import { Input } from '../../../shared/ui/inputs';

export type InstallmentFormState = {
  name: string;
  installmentValue: string;
  totalInstallments: string;
  startMonth: string;
  card: string;
};

interface InstallmentFormProps {
  form: InstallmentFormState;
  setForm: Dispatch<SetStateAction<InstallmentFormState>>;
  cards: CardBillItem[];
}

function buildCardOptions(cards: CardBillItem[], selectedCard: string) {
  const options = cards.map((card) => ({ value: card.id, label: normalizeCardName(card.name) }));

  // `outro` é como uma parcela sem cartão volta do banco: não é um cartão removido.
  if (
    selectedCard &&
    selectedCard !== DEFAULT_CARD_ID &&
    !options.some((option) => option.value === selectedCard)
  ) {
    options.unshift({ value: selectedCard, label: `${selectedCard} (removido)` });
  }

  return [{ value: '', label: 'Sem cartão' }, ...options];
}

export function InstallmentForm({ form, setForm, cards }: InstallmentFormProps) {
  const cardOptions = buildCardOptions(cards, form.card);

  return (
    <>
      <div className="form-grid tri">
        <Input
          label="Nome"
          value={form.name}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, name: e.target.value }))
          }
          placeholder="HBO, Teclado, Kit PC..."
        />
        <Input
          label="Valor da parcela"
          type="text"
          value={form.installmentValue}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({
              ...prev,
              installmentValue: applyMoneyMaskPreservingCaret(e.target),
            }))
          }
          inputMode="numeric"
          autoComplete="off"
          placeholder="0,00"
        />
        <Input
          label="Total de parcelas"
          type="number"
          min="1"
          step="1"
          value={form.totalInstallments}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, totalInstallments: e.target.value }))
          }
          placeholder="12"
        />
      </div>
      <div className="form-grid">
        <Input
          label="Mês de início"
          type="month"
          value={form.startMonth}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, startMonth: e.target.value }))
          }
        />
        <label className="field">
          <span>Cartão</span>
          <select
            value={form.card === DEFAULT_CARD_ID ? '' : form.card}
            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
              setForm((prev) => ({ ...prev, card: e.target.value }))
            }
            aria-label="Cartão"
          >
            {cardOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}
