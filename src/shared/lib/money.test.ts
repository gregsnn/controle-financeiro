import { describe, expect, it } from 'vitest';
import { fromCents, sumMoney, toCents } from './money';

describe('money', () => {
  it('converte reais em centavos inteiros', () => {
    expect(toCents(45.9)).toBe(4590);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(undefined)).toBe(0);
    expect(toCents(Number.NaN)).toBe(0);
    expect(fromCents(4590)).toBe(45.9);
  });

  it('soma sem erro de arredondamento', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(sumMoney(Array.from({ length: 10 }, () => 0.1))).toBe(1);
    expect(sumMoney([19.99, 5.01, -25])).toBe(0);
  });
});
