import { describe, expect, it } from 'vitest';
import { capitalizeWords, formatMonthYear, formatPercent, getNumberFormat } from './intl';

describe('formatadores Intl', () => {
  it('memoiza por opções', () => {
    expect(getNumberFormat({ maximumFractionDigits: 1 })).toBe(
      getNumberFormat({ maximumFractionDigits: 1 })
    );
  });

  it('formata mês/ano e porcentagem em pt-BR', () => {
    expect(formatMonthYear(new Date(2026, 11, 1))).toBe('Dezembro De 2026');
    expect(formatPercent(12.345)).toBe('12,3');
    expect(capitalizeWords('pago x pendente')).toBe('Pago X Pendente');
  });
});
