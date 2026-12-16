import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { FinanceData } from '../../domain/types';
import { createFinanceStore } from '../../state/financeStore';
import { createWriteQueue } from '../../state/writeQueue';
import { runFinanceRepositoryContract } from '../financeRepository.contract';
import { emptyFinanceData } from '../schema';
import { FinanceDatabase } from './db';
import { DexieFinanceRepository } from './dexieFinanceRepository';

let dbCounter = 0;
const newRepo = () => new DexieFinanceRepository(new FinanceDatabase(`repo-test-${dbCounter++}`));

runFinanceRepositoryContract('Dexie', async () => newRepo());

function dataWith(prefix: string, count: number): FinanceData {
  return {
    ...emptyFinanceData(),
    fixedExpenses: Array.from({ length: count }, (_, i) => ({
      id: `${prefix}_fixed_${i}`,
      name: `Fixa ${i}`,
      amount: 10 + i,
      dueDay: 5,
      category: 'casa',
      paymentMethod: 'pix',
      card: null,
      active: true,
      startMonth: '2026-01',
      endMonth: null,
      notes: '',
    })),
    variableExpenses: Array.from({ length: count }, (_, i) => ({
      id: `${prefix}_var_${i}`,
      name: `Gasto ${i}`,
      amount: 5 + i,
      date: '2026-12-14',
      monthKey: '2026-12',
      category: 'outro',
      paymentMethod: 'pix',
      card: null,
      paid: true,
      notes: '',
    })),
    monthOverrides: [
      {
        id: `${prefix}_ovr`,
        type: 'cardBillAmount',
        itemId: 'card_1',
        monthKey: '2026-12',
        amount: 300,
      },
    ],
    cards: [{ id: 'card_1', name: 'Inter', dueDay: 10, order: 0 }],
    settings: { theme: 'dark' },
  };
}

async function ids(repo: DexieFinanceRepository) {
  return {
    fixed: (await repo.fixedExpenses.list()).map((item) => item.id).sort(),
    variable: (await repo.variableExpenses.list()).map((item) => item.id).sort(),
    overrides: (await repo.monthOverrides.list()).map((item) => item.id).sort(),
  };
}

function expectedIds(data: FinanceData) {
  return {
    fixed: data.fixedExpenses.map((item) => item.id).sort(),
    variable: data.variableExpenses.map((item) => item.id).sort(),
    overrides: data.monthOverrides.map((item) => item.id).sort(),
  };
}

async function setup() {
  const repo = newRepo();
  const queue = createWriteQueue(repo, 250);
  const store = createFinanceStore(repo, { queue });
  await store.actions.hydrate();
  return { repo, queue, store };
}

describe('store + Dexie (IndexedDB)', () => {
  it('import grava 100% no IndexedDB antes de trocar o estado; save antigo não sobrescreve', async () => {
    const { repo, queue, store } = await setup();
    store.actions.add('variableExpenses', { id: 'stale', name: 'Antigo', amount: 1 });

    const imported = dataWith('imported', 25);
    await store.actions.importBackup(imported);

    expect(await ids(repo)).toEqual(expectedIds(imported));
    expect(store.getState().data.variableExpenses).toHaveLength(25);

    await new Promise((resolve) => setTimeout(resolve, 300));
    await queue.flush();
    expect(await ids(repo)).toEqual(expectedIds(imported));
    expect(await repo.settings.get()).toEqual({ theme: 'dark' });
  });

  it('uma escrita já em andamento termina antes do import (fila serial)', async () => {
    const { repo, store } = await setup();
    store.actions.add('variableExpenses', { id: 'inflight', name: 'X', amount: 1 });
    const inflight = store.actions.flush();
    const imported = dataWith('imported', 10);
    await store.actions.importBackup(imported);
    await inflight;

    expect(await ids(repo)).toEqual(expectedIds(imported));
  });

  it('reset limpa as tabelas, mantém o banco e deixa um estado vazio válido', async () => {
    const { repo, store } = await setup();
    await store.actions.importBackup(dataWith('data', 5));

    await store.actions.reset();

    expect(await repo.fixedExpenses.list({ includeDeleted: true })).toEqual([]);
    expect(await repo.variableExpenses.list({ includeDeleted: true })).toEqual([]);
    expect(store.getState().data.meta.lastResetAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    store.actions.add('variableExpenses', { name: 'Mercado', amount: 50 });
    await store.actions.flush();
    expect(await repo.variableExpenses.list()).toHaveLength(1);
  });

  it('edição grava só o item alterado (escrita incremental)', async () => {
    const { repo, store } = await setup();
    await store.actions.importBackup(dataWith('data', 3));
    const before = await repo.variableExpenses.list();

    store.actions.update('variableExpenses', 'data_var_1', { amount: 999 });
    await store.actions.flush();

    const after = await repo.variableExpenses.list();
    const changed = after.filter(
      (item) => before.find((old) => old.id === item.id)?.updatedAt !== item.updatedAt
    );
    expect(changed.map((item) => item.id)).toEqual(['data_var_1']);
  });
});
