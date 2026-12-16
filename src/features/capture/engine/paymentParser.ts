import { tokenizeCaptureText } from './tokenizer';

/** Palavra da frase → forma de pagamento (DADOS-10: dinheiro e vale entram aqui). */
export const PAYMENT_ALIASES: Record<string, string> = {
  pix: 'pix',
  debito: 'debito',
  boleto: 'boleto',
  cartao: 'cartao',
  credito: 'cartao',
  dinheiro: 'dinheiro',
  especie: 'dinheiro',
  cash: 'dinheiro',
  vr: 'vale',
  va: 'vale',
  vale: 'vale',
  'vale-refeicao': 'vale',
  'vale-alimentacao': 'vale',
  alelo: 'vale',
  sodexo: 'vale',
  pluxee: 'vale',
};

export function parsePaymentMethod(input: string, allowedPaymentMethods: string[]): string | null {
  const allowed = new Set(allowedPaymentMethods);
  const tokens = tokenizeCaptureText(input);

  for (const token of tokens) {
    const method = PAYMENT_ALIASES[token.normalized.replace(/[.,;:!?]+$/, '')];
    if (method && allowed.has(method)) return method;
  }

  return null;
}
