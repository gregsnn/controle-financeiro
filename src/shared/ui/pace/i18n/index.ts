import { createT } from '../../../lib/i18n';
import { pacePtBR } from './pt-BR';

export type PaceMessageKey = keyof typeof pacePtBR;

export const t = createT({ 'pt-BR': pacePtBR });
