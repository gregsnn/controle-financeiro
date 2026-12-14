import { createT } from '../../../shared/lib/i18n';
import { todayPtBR } from './pt-BR';

export type TodayMessageKey = keyof typeof todayPtBR;

export const t = createT({ 'pt-BR': todayPtBR });
