import { useMemo } from 'react';
import { DEFAULT_CARD_ID, OVERRIDE_TYPES } from '../../../shared/domain/constants';
import type { MonthViewInstallment } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { addMonths, parseMonthKey } from '../../../shared/lib/dates';
import { getDateFormat } from '../../../shared/lib/format/intl';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthInstallments,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { CommitmentList } from '../../../shared/ui/crud/CommitmentList';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isIntegerIn,
  isPositiveMoney,
} from '../../../shared/ui/crud/formValidation';
import { CategoryTile } from '../../../shared/ui/category/CategoryTile';
import type { CommitmentGroup } from '../../../shared/ui/crud/CommitmentList';
import { PaidStatus } from '../../../shared/ui/crud/PaidStatus';
import { t } from '../i18n';
import { InstallmentForm, type InstallmentFormState } from './InstallmentForm';
import {
  buildInstallmentPayload,
  createInstallmentEditForm,
  createInstallmentEmptyForm,
} from './installmentFormHelpers';

type InstallmentPayload = NonNullable<ReturnType<typeof buildInstallmentPayload>>;

const GROUPS: CommitmentGroup[] = [
  { id: 'ending', title: t('group.ending'), tile: t('group.ending'), tone: 'brand' },
  { id: 'ongoing', title: t('group.ongoing'), tile: t('group.ongoing'), tone: 'later' },
  { id: 'done', title: t('group.done'), tile: t('group.doneTile'), tone: 'done' },
];

/** Até quantas parcelas restantes o parcelamento "termina logo". */
const ENDING_WITHIN = 2;
/** Acima disso a barra vira contínua (segmentos finos demais). */
const MAX_SEGMENTS = 24;

const monthShort = (monthKey: string) => {
  const date = parseMonthKey(monthKey);
  const month = getDateFormat({ month: 'short' }).format(date).replace('.', '');
  return `${month}/${date.getFullYear()}`;
};

function Progress({ current, total }: { current: number; total: number }) {
  const label = t('row.meter', { current, total });
  if (total > MAX_SEGMENTS) {
    return (
      <span className="meter-seg" role="img" aria-label={label}>
        <i className="on" style={{ flex: current }} />
        <i style={{ flex: Math.max(total - current, 0) }} />
      </span>
    );
  }
  return (
    <span className="meter-seg" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} className={index < current ? 'on' : undefined} />
      ))}
    </span>
  );
}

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
  const monthKey = useFinanceSelector(selectViewMonth);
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
      total={t('section.total', {
        amount: formatBRL(total),
        paid: items.filter((item) => item.paid).length,
        count: items.length,
      })}
      actions={{
        add: (payload) => add('installments', payload),
        update: (id, payload) => update('installments', id, payload),
        remove: (id) => remove('installments', id),
      }}
      emptyForm={() => createInstallmentEmptyForm(cards[0]?.id ?? '')}
      toForm={createInstallmentEditForm}
      fromForm={buildInstallmentPayload}
      validate={(form) =>
        firstPending([
          [hasText(form.name), FORM_MESSAGES.name],
          [isPositiveMoney(form.installmentValue), FORM_MESSAGES.amount],
          [isIntegerIn(form.totalInstallments, 1, 999), FORM_MESSAGES.totalInstallments],
          [hasText(form.startMonth), FORM_MESSAGES.startMonth],
        ])
      }
      renderForm={(form, setForm) => (
        <InstallmentForm form={form} setForm={setForm} cards={cards} />
      )}
      groups={GROUPS}
      summaryNote={t('group.note', { amount: formatBRL(total) })}
      summaryTotal={t('group.totalTile')}
      renderRow={(item) => {
        const left = item.totalInstallments - item.currentInstallment;
        const cardName =
          cardNames[item.card] ??
          (item.card && item.card !== DEFAULT_CARD_ID
            ? normalizeCardName(item.card)
            : t('card.none'));
        return {
          group: item.paid ? 'done' : left <= ENDING_WITHIN ? 'ending' : 'ongoing',
          amount: Number(item.installmentValue || 0),
          tile: <CategoryTile category={item.category} />,
          subtitle: (
            <>
              {t('row.of', {
                card: cardName,
                current: item.currentInstallment,
                total: item.totalInstallments,
              })}
              <span className="tags">
                <span className="tag brand">
                  {left <= 0
                    ? t('row.last')
                    : t('row.ends', { month: monthShort(addMonths(monthKey, left)) })}
                </span>
              </span>
              <Progress current={item.currentInstallment} total={item.totalInstallments} />
            </>
          ),
          value: formatBRL(item.installmentValue),
          trailing: (
            <PaidStatus
              variant="circle"
              paid={item.paid}
              paidLabel={t('row.paid')}
              todoLabel={t('row.markPaid')}
              name={item.name}
              onChange={(paid) =>
                toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, item.id, paid)
              }
            />
          ),
        };
      }}
    />
  );
}
