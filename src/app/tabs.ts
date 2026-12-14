import type { AppMessageKey } from './i18n';

export type TabId = 'resumo' | 'gastos' | 'parcelas' | 'receitas';

export interface Tab {
  id: TabId;
  labelKey: AppMessageKey;
}

export const TABS: readonly Tab[] = [
  { id: 'resumo', labelKey: 'tabs.resumo' },
  { id: 'gastos', labelKey: 'tabs.gastos' },
  { id: 'parcelas', labelKey: 'tabs.parcelas' },
  { id: 'receitas', labelKey: 'tabs.receitas' },
];
