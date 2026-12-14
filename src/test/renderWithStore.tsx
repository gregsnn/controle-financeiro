import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import type { FinanceData } from '../shared/domain/types';
import { InMemoryFinanceRepository } from '../shared/persistence/memory/inMemoryFinanceRepository';
import { emptyFinanceData } from '../shared/persistence/schema';
import { createFinanceStore, type FinanceStore } from '../shared/state/financeStore';
import { StoreProvider } from '../shared/state/StoreProvider';

export interface TestStoreOptions {
  data?: Partial<FinanceData>;
  now?: () => Date;
}

/** Store já hidratado sobre um repositório em memória. */
export async function createTestStore(options: TestStoreOptions = {}) {
  const repo = new InMemoryFinanceRepository();
  const data = { ...emptyFinanceData(), ...options.data };
  const at = new Date(0).toISOString();
  const stampAll = <T extends { id: string }>(items: T[]) =>
    items.map((item) => ({ ...item, updatedAt: at, deletedAt: null }));
  await repo.replaceAll({
    fixedExpenses: stampAll(data.fixedExpenses),
    variableExpenses: stampAll(data.variableExpenses),
    installments: stampAll(data.installments),
    revenues: stampAll(data.revenues),
    monthOverrides: stampAll(data.monthOverrides),
    cards: stampAll(data.cards),
    settings: data.settings,
    meta: data.meta,
  });
  const store = createFinanceStore(repo, { now: options.now, writeDelayMs: 0 });
  await store.actions.hydrate();
  return { store, repo };
}

export function StoreWrapper({ store, children }: { store: FinanceStore; children: ReactNode }) {
  return <StoreProvider store={store}>{children}</StoreProvider>;
}

/** Renderiza `ui` dentro de um `StoreProvider` com store em memória já pronto. */
export async function renderWithStore(
  ui: ReactElement,
  options: TestStoreOptions & { render?: Omit<RenderOptions, 'wrapper'> } = {}
) {
  const { store, repo } = await createTestStore(options);
  const result = render(ui, {
    ...options.render,
    wrapper: ({ children }) => <StoreWrapper store={store}>{children}</StoreWrapper>,
  });
  return { ...result, store, repo };
}
