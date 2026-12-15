import { useEffect } from 'react';
import type { VariableExpense } from '../../../../shared/domain/types';
import { formatMoneyInput } from '../../../../shared/lib/format/moneyInput';
import { useFinanceActions, useFinanceSelector } from '../../../../shared/state/hooks';
import { selectCards, selectToday } from '../../../../shared/state/selectors';
import { EntityFormModal } from '../../../../shared/ui/crud/EntityFormModal';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  moneyCheck,
} from '../../../../shared/ui/crud/formValidation';
import { useEntityCrud } from '../../../../shared/ui/crud/useEntityCrud';
import { showToast } from '../../../../shared/ui/Toast';
import { t } from '../../i18n';
import { VariableExpenseForm } from './VariableExpenseForm';
import {
  buildVariableExpensePayload,
  isDateInRange,
  variableDateRange,
  type VariableExpenseFormState,
  type VariableExpensePayload,
} from './variableExpenseForm';

/** O que o Anotar já entendeu, para começar o formulário (mesmo formato de `ExpensePrefill`). */
export interface ExpenseFormPrefill {
  name: string;
  amount: number | null;
  date: string;
  category: string;
  paymentMethod: string;
  card: string | null;
}

const LABELS = {
  create: { title: t('entries.createTitle'), submitLabel: t('entries.createSubmit') },
  edit: { title: t('entries.editTitle'), submitLabel: t('entries.editSubmit') },
};

function formFrom(prefill: ExpenseFormPrefill, firstCard: string): VariableExpenseFormState {
  return {
    name: prefill.name,
    amount: prefill.amount ? formatMoneyInput(prefill.amount) : '',
    date: prefill.date,
    category: prefill.category,
    // A categoria que o Anotar entendeu (diferente de "outro") é uma escolha: o nome não a troca.
    categoryChosen: prefill.category !== 'outro',
    paymentMethod: prefill.paymentMethod,
    card: prefill.card ?? (prefill.paymentMethod === 'cartao' ? firstCard : ''),
    notes: '',
  };
}

/**
 * Formulário completo de gasto, aberto pelo "preencher campo a campo" do Anotar gasto
 * (TELAS-09): a única porta para registrar é o Anotar, e o formulário começa com o que a
 * frase disse e os mesmos padrões (Pix sem outra forma, hoje, categoria pelo nome).
 */
export function ExpenseCreateModal({
  prefill,
  onClose,
  suggestCategory,
}: {
  /** `null`: fechado. */
  prefill: ExpenseFormPrefill | null;
  onClose: () => void;
  suggestCategory: (name: string) => string;
}) {
  const cards = useFinanceSelector(selectCards);
  const today = useFinanceSelector(selectToday);
  const { add } = useFinanceActions();
  const range = variableDateRange(today);
  const crud = useEntityCrud<VariableExpense, VariableExpenseFormState, VariableExpensePayload>({
    actions: {
      add: (payload) => add('variableExpenses', payload),
      update: () => {},
      remove: () => {},
    },
    emptyForm: () => formFrom(prefill ?? emptyPrefill(today), cards[0]?.id ?? ''),
    toForm: () => formFrom(emptyPrefill(today), cards[0]?.id ?? ''),
    fromForm: (form) =>
      buildVariableExpensePayload(form, form.date.slice(0, 7) || today.slice(0, 7)),
    validate: (form) =>
      firstPending([
        [hasText(form.name), FORM_MESSAGES.description],
        moneyCheck(form.amount),
        [form.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(form.date), FORM_MESSAGES.date],
        [
          isDateInRange(form.date, today),
          t('entries.dateRange', {
            from: range.min.split('-').reverse().join('/'),
            to: range.max.split('-').reverse().join('/'),
          }),
        ],
      ]),
    onSaved: (payload) => {
      onClose();
      showToast({ text: t('entries.createSaved', { name: payload.name }) });
    },
  });
  const { openCreate, isOpen, closeModal } = crud;
  useEffect(() => {
    if (prefill && !isOpen) openCreate();
    if (!prefill && isOpen) closeModal();
    // Só acompanha a abertura vinda do Anotar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  return (
    <EntityFormModal
      open={prefill !== null && crud.isOpen}
      mode="create"
      labels={LABELS}
      onClose={() => {
        crud.closeModal();
        onClose();
      }}
      onSubmit={crud.submit}
      error={crud.error}
    >
      <VariableExpenseForm
        form={crud.form}
        setForm={crud.setForm}
        cards={cards}
        suggestCategory={suggestCategory}
      />
    </EntityFormModal>
  );
}

const emptyPrefill = (today: string): ExpenseFormPrefill => ({
  name: '',
  amount: null,
  date: today,
  category: 'outro',
  paymentMethod: 'pix',
  card: null,
});
