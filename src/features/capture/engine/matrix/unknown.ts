import type { CaptureExample } from '../types';
import { example as e } from './helpers';

const U = 'unknown' as const;

export const UNKNOWN_EXAMPLES: CaptureExample[] = [
  e('cartao 200', U, 'cartão sem identificação', { requiresReview: true }),
  e('oi', U, 'saudação', { requiresReview: true }),
  e('mercado', U, 'sem valor', { requiresReview: true }),
  e('comprei coisa', U, 'sem valor nem cartão', { requiresReview: true }),
  e('cartao 1500 vence 10', U, 'cartão genérico com vencimento', { requiresReview: true }),
  e('obrigado', U, 'agradecimento', { requiresReview: true }),
  e('uber', U, 'só descrição', { requiresReview: true }),
  e('ajuda', U, 'pedido de ajuda', { requiresReview: true }),
  e('pix', U, 'só método', { requiresReview: true }),
  e('3x', U, 'só parcelas', { requiresReview: true }),
];
