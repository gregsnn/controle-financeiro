import {
  useId,
  type ChangeEvent,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from 'react';
import { DEFAULT_CARD_ID } from '../../../shared/domain/constants';
import type { CardBillItem } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { MoneyInput } from '../../../shared/ui/inputs/MoneyInput';
import { Input } from '../../../shared/ui/inputs';
import { t } from '../i18n';
import { installmentValueOf } from './installmentFormHelpers';
import { nextRovingIndex } from '../../../shared/ui/roving';

export type InstallmentFormState = {
  name: string;
  installmentValue: string;
  totalInstallments: string;
  startMonth: string;
  card: string;
  /** Id do parcelamento em edição (para validar o total contra a parcela atual). */
  editingId?: string;
  /**
   * O que o campo de valor guarda (USO-26): a parcela (padrão) ou o total da compra, que
   * vira parcela ao salvar (total ÷ parcelas).
   */
  valueMode?: 'parcela' | 'total';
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
    options.unshift({
      value: selectedCard,
      label: t('form.cardRemoved', { name: selectedCard }),
    });
  }

  return [{ value: '', label: t('card.noneOption') }, ...options];
}

export function InstallmentForm({ form, setForm, cards }: InstallmentFormProps) {
  const cardOptions = buildCardOptions(cards, form.card);
  const total = form.valueMode === 'total';
  const modeId = useId();
  const choose = (valueMode: 'parcela' | 'total') => setForm((prev) => ({ ...prev, valueMode }));
  const onArrows = (event: KeyboardEvent<HTMLDivElement>) => {
    const options = ['parcela', 'total'] as const;
    const next = nextRovingIndex(event.key, total ? 1 : 0, options.length);
    if (next === null) return;
    event.preventDefault();
    choose(options[next]);
    const radios = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios[next]?.focus();
  };
  // Mostra a conta feita: "10x de R$ 300,00" (total) ou "Total: R$ 3.000,00" (parcela).
  const value = installmentValueOf(form);
  const count = Number(form.totalInstallments);
  const hasCount = Number.isInteger(count) && count >= 1;
  const hint =
    value === null || !hasCount
      ? t(total ? 'form.hintTotal' : 'form.hintParcela')
      : total
        ? t('form.resultTotal', { count, amount: formatBRL(value) })
        : t('form.resultParcela', { amount: formatBRL(value * count) });

  return (
    <>
      <div className="form-grid">
        <Input
          required
          label={t('form.name')}
          value={form.name}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, name: e.target.value }))
          }
          placeholder={t('form.namePlaceholder')}
        />
        <div className="field">
          <span id={modeId}>{t('form.valueMode')}</span>
          <div
            className="segmented"
            role="radiogroup"
            aria-labelledby={modeId}
            onKeyDown={onArrows}
          >
            <button
              type="button"
              role="radio"
              aria-checked={!total}
              tabIndex={total ? -1 : 0}
              onClick={() => choose('parcela')}
            >
              {t('form.modeParcela')}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={total}
              tabIndex={total ? 0 : -1}
              onClick={() => choose('total')}
            >
              {t('form.modeTotal')}
            </button>
          </div>
        </div>
      </div>
      <div className="form-grid">
        <MoneyInput
          required
          label={t(total ? 'form.totalValue' : 'form.parcelaValue')}
          value={form.installmentValue}
          onChange={(value) => setForm((prev) => ({ ...prev, installmentValue: value }))}
        />
        <Input
          required
          label={t('form.count')}
          type="number"
          min="1"
          step="1"
          value={form.totalInstallments}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, totalInstallments: e.target.value }))
          }
          placeholder={t('form.countPlaceholder')}
        />
      </div>
      <p className="field-hint" aria-live="polite">
        {hint}
      </p>
      <div className="form-grid">
        <Input
          required
          label={t('form.startMonth')}
          type="month"
          value={form.startMonth}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, startMonth: e.target.value }))
          }
        />
        <label className="field">
          <span>{t('form.card')}</span>
          <select
            value={form.card === DEFAULT_CARD_ID ? '' : form.card}
            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
              setForm((prev) => ({ ...prev, card: e.target.value }))
            }
            aria-label={t('form.card')}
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
