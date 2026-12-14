import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import { DESTINATIONS, parseRoute, routeHash } from './navigation';

describe('navegação', () => {
  it('tem no máximo quatro destinos, com os rótulos do produto', () => {
    expect(DESTINATIONS.map((destination) => t(destination.labelKey))).toEqual([
      'Hoje',
      'Lançamentos',
      'Compromissos',
      'Cartões',
    ]);
  });

  it('lê a rota do hash e cai em Hoje quando não reconhece', () => {
    expect(parseRoute('#/cartoes').id).toBe('cartoes');
    expect(parseRoute('').id).toBe('hoje');
    expect(parseRoute('#/qualquer').id).toBe('hoje');
  });

  it('ignora links de importação', () => {
    expect(parseRoute('#import=abc123').id).toBe('hoje');
  });

  it('preserva parâmetros', () => {
    expect(parseRoute('#/compromissos?novo=receita')).toEqual({
      id: 'compromissos',
      params: { novo: 'receita' },
    });
    expect(routeHash('compromissos', { novo: 'receita' })).toBe('#/compromissos?novo=receita');
    expect(routeHash('hoje')).toBe('#/hoje');
  });
});
