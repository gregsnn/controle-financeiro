import { createSectionLabels } from '../../../shared/ui/crud/createSectionLabels';
import { installmentColumns, t } from '../i18n';

export const INSTALLMENT_LABELS = createSectionLabels({
  title: t('section.title'),
  description: t('section.description'),
  addLabel: t('section.add'),
  emptyText: t('section.empty'),
  columns: installmentColumns,
  createTitle: t('modal.createTitle'),
  createSubmitLabel: t('modal.createSubmit'),
  editTitle: t('modal.editTitle'),
  editSubmitLabel: t('modal.editSubmit'),
  deleteTitle: t('delete.title'),
  deleteMessage: (name: string) => t('delete.message', { name }),
});
