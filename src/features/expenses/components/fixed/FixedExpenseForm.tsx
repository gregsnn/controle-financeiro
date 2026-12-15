import { type ChangeEvent, type Dispatch, type SetStateAction } from 'react';
import type { CardBillItem } from '../../../../shared/domain/types';
import { normalizeCardName } from '../../../../shared/lib/i18n';
import { MoneyInput } from '../../../../shared/ui/inputs/MoneyInput';
import { categoryOptions } from '../../../../shared/ui/constants';
import { Input } from '../../../../shared/ui/inputs';
import {
  ScopeField,
  type ScopeChoice,
  type ScopeLabels,
} from '../../../../shared/ui/crud/ScopeField';
import { t } from '../../i18n';
import type { FixedEditScope } from './fixedEdit';

export type FixedExpenseFormState = {
  name: string;
  amount: string;
  dueDay: string;
  startMonth: string;
  paymentMethod: string;
  card: string;
  category: string;
  /** Id da fixa em edição (para saber se ela já valia em meses passados). */
  editingId?: string;
  /** A partir de quando vale a mudança (DADOS-14); padrão: deste mês em diante. */
  scope?: FixedEditScope;
};

/** Pergunta "só este mês / daqui em diante", quando a edição mexeria em meses passados. */
export type FixedScopeChoice = ScopeChoice;

export const FIXED_SCOPE_LABELS: ScopeLabels = {
  label: t('fixed.scopeLabel'),
  month: (month) => t('fixed.scopeMonth', { month }),
  forward: (month) => t('fixed.scopeForward', { month }),
  monthHint: (month) => t('fixed.scopeMonthHint', { month }),
  forwardHint: (month) => t('fixed.scopeForwardHint', { month }),
  forwardOnlyHint: (month) => t('fixed.scopeForwardOnlyHint', { month }),
};

interface FixedExpenseFormProps {
  form: FixedExpenseFormState;
  setForm: Dispatch<SetStateAction<FixedExpenseFormState>>;
  cards: CardBillItem[];
  scopeChoice?: FixedScopeChoice | null;
}

function buildPaymentOptions(cards: CardBillItem[], selectedPaymentMethod: string) {
  const options = [
    { value: 'boleto', label: 'Boleto' },
    { value: 'pix', label: 'Pix' },
    ...cards.map((card) => ({ value: card.id, label: normalizeCardName(card.name) })),
  ];

  if (selectedPaymentMethod && !options.some((option) => option.value === selectedPaymentMethod)) {
    options.unshift({
      value: selectedPaymentMethod,
      label: `${selectedPaymentMethod} (removido)`,
    });
  }

  return options;
}

function buildCardOptions(cards: CardBillItem[], selectedCard: string) {
  const options = cards.map((card) => ({ value: card.id, label: normalizeCardName(card.name) }));

  if (selectedCard && !options.some((option) => option.value === selectedCard)) {
    options.unshift({ value: selectedCard, label: `${selectedCard} (removido)` });
  }

  return options;
}
export function FixedExpenseForm({ form, setForm, cards, scopeChoice }: FixedExpenseFormProps) {
  const paymentOptions = buildPaymentOptions(cards, form.paymentMethod);
  const cardOptions = buildCardOptions(cards, form.card);

  return (
    <>
      <div className="form-grid">
        <Input
          required
          label={t('fixed.name')}
          value={form.name}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, name: e.target.value }))
          }
          placeholder={t('fixed.namePlaceholder')}
        />
        <MoneyInput
          required
          label={t('fixed.amount')}
          value={form.amount}
          onChange={(value) => setForm((prev) => ({ ...prev, amount: value }))}
        />
      </div>
      <div className="form-grid">
        <Input
          label={t('fixed.dueDayLabel')}
          type="number"
          min="1"
          max="31"
          step="1"
          value={form.dueDay}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, dueDay: e.target.value }))
          }
          placeholder={t('fixed.dueDayPlaceholder')}
        />
        <Input
          required
          label={t('fixed.startMonth')}
          type="month"
          value={form.startMonth}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setForm((prev) => ({ ...prev, startMonth: e.target.value }))
          }
          placeholder=""
        />
      </div>
      <div className="form-grid">
        <label className="field">
          <span>{t('fixed.paymentMethod')}</span>
          <select
            value={form.paymentMethod}
            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
              setForm((prev) => ({ ...prev, paymentMethod: e.target.value }))
            }
          >
            {paymentOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {cards.length === 0 ? (
          <p className="field-hint form-span">{t('fixed.noCardHint')}</p>
        ) : null}
        {form.paymentMethod === 'cartao' ? (
          <label className="field">
            <span>{t('fixed.card')}</span>
            <select
              value={form.card}
              onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                setForm((prev) => ({ ...prev, card: e.target.value }))
              }
            >
              {cardOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span>{t('fixed.category')}</span>
          <select
            value={form.category}
            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
              setForm((prev) => ({ ...prev, category: e.target.value }))
            }
          >
            {categoryOptions(form.category).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {scopeChoice ? (
        <ScopeField
          choice={scopeChoice}
          scope={form.scope ?? 'forward'}
          labels={FIXED_SCOPE_LABELS}
          onChange={(scope) => setForm((prev) => ({ ...prev, scope }))}
        />
      ) : null}
    </>
  );
}
