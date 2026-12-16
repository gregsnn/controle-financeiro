/**
 * Dinheiro: o app guarda reais com duas casas, mas toda soma e comparação passa por
 * centavos inteiros, para 0,10 + 0,20 dar 0,30. No banco e na API o valor vai em centavos.
 */
export function toCents(value: unknown): number {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/** Soma valores em reais sem erro de arredondamento. */
export function sumMoney(values: Iterable<unknown>): number {
  let cents = 0;
  for (const value of values) cents += toCents(value);
  return fromCents(cents);
}
