import { describe, expect, it } from 'vitest';
import { createT, interpolate, normalizeCardName } from './index';

describe('createT', () => {
  const t = createT({ 'pt-BR': { hello: 'Olá, {name}!', plain: 'Texto' } as const });

  it('traduz e interpola parâmetros', () => {
    expect(t('plain')).toBe('Texto');
    expect(t('hello', { name: 'Ana' })).toBe('Olá, Ana!');
  });

  it('mantém placeholders sem valor', () => {
    expect(interpolate('{a} e {b}', { a: 1 })).toBe('1 e {b}');
  });
});

describe('normalizeCardName', () => {
  it('reconhece apelidos com e sem acento', () => {
    expect(normalizeCardName('nu cartão')).toBe('Nubank');
    expect(normalizeCardName('  ITAÚ ')).toBe('Itaú');
    expect(normalizeCardName('banco bv')).toBe('BV');
  });

  it('devolve nomes desconhecidos sem mudança', () => {
    expect(normalizeCardName('Meu Cartão')).toBe('Meu Cartão');
    expect(normalizeCardName('')).toBe('');
  });
});
