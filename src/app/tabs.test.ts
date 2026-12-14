import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import { TABS } from './tabs';

describe('TABS', () => {
  it('mantém os ids estáveis e os rótulos do produto', () => {
    expect(TABS.map((tab) => tab.id)).toEqual(['resumo', 'gastos', 'parcelas', 'receitas']);
    expect(TABS.map((tab) => t(tab.labelKey))).toEqual([
      'Resumo',
      'Despesas',
      'Cartões',
      'Receitas',
    ]);
  });
});
