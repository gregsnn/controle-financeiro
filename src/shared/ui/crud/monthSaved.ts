import { formatBRL } from '../../lib/format/currency';
import { t } from './i18n';
import type { EditScope } from './ScopeField';

/** Aviso depois de salvar o valor do mês ("Luz: R$ 180,00 só em dezembro."). */
export function monthSavedText(name: string, amount: number, scope: EditScope, month: string) {
  return t('month.saved', {
    name,
    amount: formatBRL(amount),
    when: scope === 'month' ? t('month.whenMonth', { month }) : t('month.whenForward', { month }),
  });
}
