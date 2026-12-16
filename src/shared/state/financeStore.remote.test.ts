import { describe, expect, it, vi } from 'vitest';
import type { Synced, VariableExpense } from '../domain/types';
import type { RemoteChanges, SyncedLists } from '../persistence/financeRepository';
import { InMemoryFinanceRepository } from '../persistence/memory/inMemoryFinanceRepository';
import { createFinanceStore } from './financeStore';
import { createWriteQueue } from './writeQueue';

const expense = (id: string, amount: number, deletedAt: string | null = null) =>
  ({
    id,
    name: id,
    amount,
    date: '2026-12-14',
    monthKey: '2026-12',
    category: 'outro',
    paymentMethod: 'pix',
    card: null,
    paid: true,
    notes: '',
    updatedAt: '2026-12-14T12:00:00.000Z',
    deletedAt,
  }) as Synced<VariableExpense>;

const lists = (partial: Partial<SyncedLists> = {}): SyncedLists => ({
  fixedExpenses: [],
  variableExpenses: [],
  installments: [],
  revenues: [],
  monthOverrides: [],
  cards: [],
  ...partial,
});

const changes = (partial: Partial<RemoteChanges>): RemoteChanges => ({
  lists: lists(),
  settings: { theme: 'light' },
  meta: { schemaVersion: 7, createdAt: '2026-01-01T00:00:00.000Z', lastResetAt: null },
  cursor: 'c0',
  ...partial,
});

function setup(first: RemoteChanges) {
  const repo = new InMemoryFinanceRepository();
  const queue = createWriteQueue(repo, 10_000);
  const pull = vi.fn(async (since: string | null) => (since === null ? first : changes({})));
  const store = createFinanceStore(repo, { queue, remote: { pull } });
  return { store, pull, queue };
}

describe('store com servidor (remote)', () => {
  it('abre com uma busca só e guarda o cursor para a próxima', async () => {
    const { store, pull } = setup(
      changes({ lists: lists({ variableExpenses: [expense('a', 10)] }), cursor: 'c1' })
    );
    await store.actions.hydrate();
    expect(pull).toHaveBeenCalledWith(null);
    expect(store.getState().data.variableExpenses.map((item) => item.id)).toEqual(['a']);

    pull.mockResolvedValueOnce(changes({ cursor: 'c2' }));
    await store.actions.pull();
    expect(pull).toHaveBeenLastCalledWith('c1');
    pull.mockResolvedValueOnce(changes({ cursor: 'c3' }));
    await store.actions.pull();
    expect(pull).toHaveBeenLastCalledWith('c2');
  });

  it('pull aplica novos, alterados e excluídos de outro aparelho', async () => {
    const { store, pull } = setup(
      changes({ lists: lists({ variableExpenses: [expense('a', 10), expense('b', 20)] }) })
    );
    await store.actions.hydrate();
    pull.mockResolvedValueOnce(
      changes({
        lists: lists({
          variableExpenses: [
            expense('a', 15),
            expense('b', 20, '2026-12-15T00:00:00.000Z'),
            expense('c', 5),
          ],
        }),
        settings: { theme: 'dark' },
        cursor: 'c1',
      })
    );
    await store.actions.pull();
    const items = store.getState().data.variableExpenses;
    expect(items.map((item) => [item.id, item.amount])).toEqual([
      ['a', 15],
      ['c', 5],
    ]);
    expect(store.getState().data.settings.theme).toBe('dark');
  });

  it('o que ainda não foi gravado aqui não é atropelado pela versão do servidor', async () => {
    const { store, pull } = setup(
      changes({ lists: lists({ variableExpenses: [expense('a', 10)] }) })
    );
    await store.actions.hydrate();
    store.actions.update('variableExpenses', 'a', { amount: 99 });
    store.actions.setTheme('dark');
    pull.mockResolvedValueOnce(
      changes({
        lists: lists({ variableExpenses: [expense('a', 11)] }),
        settings: { theme: 'light' },
        cursor: 'c1',
      })
    );
    await store.actions.pull();
    expect(store.getState().data.variableExpenses[0].amount).toBe(99);
    expect(store.getState().data.settings.theme).toBe('dark');
  });

  it('falha na busca não muda nada nem derruba o app', async () => {
    const { store, pull } = setup(
      changes({ lists: lists({ variableExpenses: [expense('a', 10)] }), cursor: 'c1' })
    );
    await store.actions.hydrate();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    pull.mockRejectedValueOnce(new Error('offline'));
    await store.actions.pull();
    expect(store.getState().data.variableExpenses).toHaveLength(1);
    pull.mockResolvedValueOnce(changes({ cursor: 'c2' }));
    await store.actions.pull();
    expect(pull).toHaveBeenLastCalledWith('c1');
  });

  it('sem servidor, pull não faz nada', async () => {
    const store = createFinanceStore(new InMemoryFinanceRepository());
    await store.actions.hydrate();
    await expect(store.actions.pull()).resolves.toBeUndefined();
  });
});
