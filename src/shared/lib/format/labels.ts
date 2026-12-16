import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '../../domain/constants';
import { normalizeCardName } from '../i18n';

/** Duas letras para o quadradinho da linha ("Nubank" → "Nu"). */
export function initials(name: string): string {
  const clean = name.trim();
  return clean ? clean.slice(0, 2).charAt(0).toUpperCase() + clean.slice(1, 2) : '?';
}

/** Rótulo de categoria em caixa de frase ("ALIMENTAÇÃO"/"alimentacao" → "Alimentacao"). */
export function sentenceCase(value: string): string {
  const lower = value.toLocaleLowerCase('pt-BR');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Só a primeira letra em maiúscula, o resto como veio ("padaria" → "Padaria", "FH6" fica).
 * Marcas que começam em minúscula seguida de maiúscula ficam como são ("iFood", "iPhone").
 */
export function capitalizeFirst(value: string): string {
  if (/^\p{Ll}\p{Lu}/u.test(value)) return value;
  return value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1);
}

interface PaymentLike {
  paymentMethod?: string;
  card?: string | null;
}

/** "Nubank, crédito", "Pix", "Boleto" ou o meio como foi salvo ("VR"). */
export function paymentLabel(item: PaymentLike, cardNames: Record<string, string>): string {
  const method = item.paymentMethod ?? '';
  if (method === 'cartao' || (!isPaymentMethod(method) && cardNames[method])) {
    const key = method === 'cartao' ? (item.card ?? '') : method;
    const name = cardNames[key] ?? (key ? normalizeCardName(key) : PAYMENT_METHOD_LABELS.cartao);
    return `${name}, crédito`;
  }
  if (isPaymentMethod(method)) return PAYMENT_METHOD_LABELS[method];
  return method || PAYMENT_METHOD_LABELS.pix;
}
