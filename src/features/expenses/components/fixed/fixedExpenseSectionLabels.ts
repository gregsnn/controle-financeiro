import { createSectionLabels } from '../../../../shared/ui/crud/createSectionLabels';
import { fixedExpenseColumns, t } from '../../i18n';

export const FIXED_EXPENSE_LABELS = createSectionLabels({
  title: t('fixed.title'),
  description: t('fixed.description'),
  addLabel: t('fixed.add'),
  emptyText: t('fixed.empty'),
  columns: fixedExpenseColumns,
  createTitle: t('fixed.createTitle'),
  createSubmitLabel: t('fixed.createSubmit'),
  editTitle: t('fixed.editTitle'),
  editSubmitLabel: t('fixed.editSubmit'),
  deleteTitle: t('fixed.deleteTitle'),
  deleteMessage: (name: string) => t('fixed.deleteMessage', { name }),
});
