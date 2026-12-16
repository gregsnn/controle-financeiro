import { DEFAULT_CARD_ID } from '../../../shared/domain/constants';
import type { CardBillItem } from '../../../shared/domain/types';
import { formatMoneyInput, parseMoneyInput } from '../../../shared/lib/format/moneyInput';
import { createFormHelpers } from '../../../shared/ui/crud/createFormHelpers';
import type { InstallmentFormState } from './InstallmentForm';

export type InstallmentItemLike = {
  id: string;
  name: string;
  installmentValue: number;
  totalInstallments: number;
  startMonth: string;
  card: string;
};

type InstallmentPayload = {
  name: string;
  installmentValue: number;
  totalInstallments: number;
  startMonth: string;
  card: string;
};

const installmentFormHelpers = createFormHelpers<
  InstallmentFormState,
  InstallmentItemLike,
  InstallmentPayload,
  [defaultCardId?: string, monthKey?: string]
>({
  // USO-26: o mês de início já vem com o mês que você está vendo.
  createEmptyForm: (defaultCardId = '', monthKey = '') => ({
    name: '',
    installmentValue: '',
    totalInstallments: '',
    startMonth: monthKey,
    card: defaultCardId,
    valueMode: 'parcela',
  }),
  createEditForm: (item) => ({
    name: item.name || '',
    installmentValue: formatMoneyInput(item.installmentValue),
    totalInstallments: String(item.totalInstallments || ''),
    startMonth: item.startMonth || '',
    card: item.card && item.card !== DEFAULT_CARD_ID ? item.card : '',
    editingId: item.id,
  }),
  buildPayload: (currentForm) => {
    const totalInstallments = Number(currentForm.totalInstallments);
    const installmentValue = installmentValueOf(currentForm);
    if (installmentValue === null || !Number.isInteger(totalInstallments) || totalInstallments < 1)
      return null;

    return {
      name: currentForm.name,
      installmentValue,
      totalInstallments,
      startMonth: currentForm.startMonth,
      card: currentForm.card,
    };
  },
});

/**
 * Valor da parcela a partir do que foi digitado (USO-26): no modo "total", o total dividido
 * pelo número de parcelas, arredondado ao centavo. `null` se faltar valor ou parcelas.
 */
export function installmentValueOf(form: InstallmentFormState): number | null {
  const typed = parseMoneyInput(form.installmentValue, { allowZero: false });
  if (typed === null) return null;
  if (form.valueMode !== 'total') return typed;
  const count = Number(form.totalInstallments);
  if (!Number.isInteger(count) || count < 1) return null;
  return Math.round((typed * 100) / count) / 100;
}

export const createInstallmentEmptyForm = installmentFormHelpers.createEmptyForm;
export const createInstallmentEditForm = installmentFormHelpers.createEditForm;
export const buildInstallmentPayload = installmentFormHelpers.buildPayload;

export function buildInstallmentCardList(cards: CardBillItem[], selectedCard: string) {
  const options = cards.map((card) => ({ value: card.id, label: card.name }));

  if (selectedCard && !options.some((option) => option.value === selectedCard)) {
    options.unshift({ value: selectedCard, label: `${selectedCard} (removido)` });
  }

  return options;
}

/**
 * Número da parcela que cai em `monthKey` com o início do formulário (DADOS-15).
 * `storedCurrent` é a parcela gravada no mês de início (capturas "3/10" começam na 3ª).
 */
export function installmentNumberInMonth(
  storedCurrent: number,
  startMonth: string,
  monthKey: string
): number | null {
  if (!/^\d{4}-\d{2}$/.test(startMonth) || monthKey < startMonth) return null;
  const [y1, m1] = startMonth.split('-').map(Number);
  const [y2, m2] = monthKey.split('-').map(Number);
  return (storedCurrent || 1) + (y2 - y1) * 12 + (m2 - m1);
}
