import { useMemo } from 'react';
import { OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { MonthViewInstallment } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { initials } from '../../../shared/lib/format/labels';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import { selectCards, selectMonthInstallments } from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { CommitmentList } from '../../../shared/ui/crud/CommitmentList';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { t } from '../i18n';
import { InstallmentForm, type InstallmentFormState } from './InstallmentForm';
import {
  buildInstallmentPayload,
  createInstallmentEditForm,
  createInstallmentEmptyForm,
} from './installmentFormHelpers';

type InstallmentPayload = NonNullable<ReturnType<typeof buildInstallmentPayload>>;

const LABELS = {
  title: t('section.title'),
  add: t('section.add'),
  empty: t('section.empty'),
  edit: t('row.edit'),
  close: t('row.close'),
  modal: {
    create: { title: t('modal.createTitle'), submitLabel: t('modal.createSubmit') },
    edit: { title: t('modal.editTitle'), submitLabel: t('modal.editSubmit') },
  },
  closeConfirm: {
    title: (name: string) => t('delete.title', { name }),
    message: (name: string) => t('delete.message', { name }),
    confirm: t('delete.confirm'),
    cancel: t('delete.cancel'),
  },
};

/** Parcelas que vencem no mês, em Compromissos. */
export function InstallmentCommitments() {
  const items = useFinanceSelector(selectMonthInstallments);
  const cards = useFinanceSelector(selectCards);
  const { add, update, remove } = useFinanceActions();
  const { toggleMonthPaid } = useMonthOverridesActions();
  const cardNames = useMemo(
    () => Object.fromEntries(cards.map((card) => [card.id, normalizeCardName(card.name)])),
    [cards]
  );
  const total = items.reduce((sum, item) => sum + Number(item.installmentValue || 0), 0);

  return (
    <CommitmentList<MonthViewInstallment, InstallmentFormState, InstallmentPayload>
      labels={LABELS}
      items={items}
      total={t('section.total', { amount: formatBRL(total) })}
      actions={{
        add: (payload) => add('installments', payload),
        update: (id, payload) => update('installments', id, payload),
        remove: (id) => remove('installments', id),
      }}
      emptyForm={() => createInstallmentEmptyForm(cards[0]?.id ?? '')}
      toForm={createInstallmentEditForm}
      fromForm={buildInstallmentPayload}
      validate={(form) =>
        !!(
          form.name.trim() &&
          form.installmentValue !== '' &&
          Number(form.totalInstallments) > 0 &&
          form.startMonth
        )
      }
      renderForm={(form, setForm) => (
        <InstallmentForm form={form} setForm={setForm} cards={cards} />
      )}
      renderRow={(item) => ({
        tile: initials(item.name).charAt(0),
        subtitle: t('row.progress', {
          current: item.currentInstallment,
          total: item.totalInstallments,
          card: cardNames[item.card] ?? (item.card ? normalizeCardName(item.card) : t('card.none')),
        }),
        value: formatBRL(item.installmentValue),
        extra: (
          <PaidStatus
            paid={item.paid}
            paidLabel={t('row.paid')}
            todoLabel={t('row.markPaid')}
            ariaLabel={t('row.markPaidLabel', { name: item.name })}
            onChange={(paid) => toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, item.id, paid)}
          />
        ),
      })}
    />
  );
}
