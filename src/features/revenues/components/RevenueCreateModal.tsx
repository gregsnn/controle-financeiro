import { useEffect } from 'react';
import { useFinanceActions, useFinanceSelector } from '../../../shared/state/hooks';
import { selectViewMonth } from '../../../shared/state/selectors';
import { CategoryGlyph } from '../../../shared/ui/category/CategoryTile';
import { EntityFormModal } from '../../../shared/ui/crud/EntityFormModal';
import {
  FORM_MESSAGES,
  firstPending,
  hasText,
  isOptionalDay,
  moneyCheck,
} from '../../../shared/ui/crud/formValidation';
import { useEntityCrud } from '../../../shared/ui/crud/useEntityCrud';
import type { Revenue } from '../../../shared/domain/types';
import { showToast } from '../../../shared/ui/Toast';
import { t } from '../i18n';
import { RevenueForm, type RevenueFormState } from './RevenueForm';
import {
  buildRevenuePayload,
  createRevenueEmptyForm,
  toRevenueCreateItem,
} from './revenueFormHelpers';

type RevenuePayload = NonNullable<ReturnType<typeof buildRevenuePayload>>;

const LABELS = {
  create: { title: t('modal.createTitle'), submitLabel: t('modal.createSubmit') },
  edit: { title: t('modal.editTitle'), submitLabel: t('modal.editSubmit') },
};

/**
 * "Adicionar receita" por cima da tela em que a pessoa está (TELAS-11): vindo de Hoje, o
 * formulário abre ali mesmo e, ao salvar, o Hoje já mostra quanto dá para gastar.
 */
export function RevenueCreateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const monthKey = useFinanceSelector(selectViewMonth);
  const { add } = useFinanceActions();
  const crud = useEntityCrud<Revenue, RevenueFormState, RevenuePayload>({
    actions: {
      add: (payload) => add('revenues', toRevenueCreateItem(payload)),
      update: () => {},
      remove: () => {},
    },
    emptyForm: () => createRevenueEmptyForm(monthKey),
    toForm: () => createRevenueEmptyForm(monthKey),
    fromForm: (form) => buildRevenuePayload(form, monthKey),
    validate: (form) =>
      firstPending([
        [hasText(form.name), FORM_MESSAGES.name],
        moneyCheck(form.amount),
        [isOptionalDay(form.paymentDay), FORM_MESSAGES.day],
      ]),
    onSaved: (payload) => {
      onClose();
      showToast({ text: t('create.saved', { name: payload.name }) });
    },
  });
  const { openCreate, isOpen, closeModal } = crud;
  useEffect(() => {
    if (open && !isOpen) openCreate();
    if (!open && isOpen) closeModal();
    // Só acompanha o `open` de fora.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <EntityFormModal
      open={open && crud.isOpen}
      mode="create"
      labels={LABELS}
      onClose={() => {
        crud.closeModal();
        onClose();
      }}
      onSubmit={crud.submit}
      error={crud.error}
      tone="receita"
      icon={<CategoryGlyph category="receita" />}
    >
      <RevenueForm form={crud.form} setForm={crud.setForm} scopeChoice={null} />
    </EntityFormModal>
  );
}
