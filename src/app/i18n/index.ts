import { createT } from '../../shared/lib/i18n';
import { appPtBR } from './pt-BR';

export type AppMessageKey = keyof typeof appPtBR;

export const t = createT({ 'pt-BR': appPtBR });
