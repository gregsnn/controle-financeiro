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
  [defaultCardId?: string]
>({
  createEmptyForm: (defaultCardId = '') => ({
    name: '',
    installmentValue: '',
    totalInstallments: '',
    startMonth: '',
    card: defaultCardId,
  }),
  createEditForm: (item) => ({
    name: item.name || '',
    installmentValue: formatMoneyInput(item.installmentValue),
    totalInstallments: String(item.totalInstallments || ''),
    startMonth: item.startMonth || '',
    card: item.card && item.card !== DEFAULT_CARD_ID ? item.card : '',
  }),
  buildPayload: (currentForm) => {
    const installmentValue = parseMoneyInput(currentForm.installmentValue, { allowZero: false });
    const totalInstallments = Number(currentForm.totalInstallments);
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
