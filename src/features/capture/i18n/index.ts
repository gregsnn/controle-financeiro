import { createT } from '../../../shared/lib/i18n';
import { capturePtBR } from './pt-BR';

export type CaptureMessageKey = keyof typeof capturePtBR;

export const t = createT({ 'pt-BR': capturePtBR });
