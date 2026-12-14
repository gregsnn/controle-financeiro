import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createActions } from '../../domain/actionFactory';
import type { FinanceState } from '../../domain/types';
import { createPersistQueue } from '../../state/persistQueue';
import { emptyFinanceState } from './schema';
import { financeRepository } from './storage';

function stateWith(prefix: string, count: number): FinanceState {
  const base = emptyFinanceState();
  return {
    ...base,
    currentDate: new Date(2026, 11, 1),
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
    settings: { theme: 'premium', cardBills: [{ id: 'card_1', name: 'Inter', dueDay: 10 }] },
  };
}

function ids(state: FinanceState) {
  return {
    fixed: state.fixedExpenses.map((item) => item.id).sort(),
    variable: state.variableExpenses.map((item) => item.id).sort(),
    overrides: state.monthOverrides.map((item) => item.id).sort(),
  };
}

function createTestActions() {
  const queue = createPersistQueue<FinanceState>(
    (state) => financeRepository.saveState(state),
    250
  );
  let current: FinanceState | null = emptyFinanceState();
  const actions = createActions(
    (updater) => {
      current = typeof updater === 'function' ? updater(current) : updater;
    },
    { repository: financeRepository, queue }
  );
  return { queue, actions, getState: () => current };
}

describe('storage (IndexedDB)', () => {
  beforeEach(async () => {
    await financeRepository.clearAll();
  });

  it('replaceAll grava 100% dos registros e apaga o que havia antes', async () => {
    await financeRepository.saveState(stateWith('old', 3));
    const next = stateWith('new', 40);

    await financeRepository.replaceAll(next);
    const loaded = await financeRepository.loadState();

    expect(ids(loaded)).toEqual(ids(next));
    expect(loaded.settings.theme).toBe('premium');
    expect(loaded.settings.cardBills).toEqual(next.settings.cardBills);
  });

  it('import espera a escrita e um save agendado antes não o sobrescreve', async () => {
    const { queue, actions, getState } = createTestActions();
    const imported = stateWith('imported', 25);

    queue.schedule(stateWith('stale', 2));
    await actions.importFinanceState(imported);

    // Logo após o import, o IndexedDB já tem tudo.
    expect(ids(await financeRepository.loadState())).toEqual(ids(imported));
    expect(getState()).toBe(imported);

    // Mesmo depois do debounce, o save antigo não roda.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await queue.flush();
    expect(ids(await financeRepository.loadState())).toEqual(ids(imported));
  });

  it('um save já em andamento termina antes do import (fila serial)', async () => {
    const { queue, actions } = createTestActions();
    const imported = stateWith('imported', 10);

    queue.schedule(stateWith('inflight', 30));
    const inflight = queue.flush();
    await actions.importFinanceState(imported);
    await inflight;

    expect(ids(await financeRepository.loadState())).toEqual(ids(imported));
  });

  it('reset limpa as tabelas, mantém o banco e deixa um estado vazio válido', async () => {
    const { actions, getState } = createTestActions();
    await financeRepository.replaceAll(stateWith('data', 5));

    await actions.resetDatabase();

    const loaded = await financeRepository.loadState();
    expect(loaded.fixedExpenses).toEqual([]);
    expect(loaded.variableExpenses).toEqual([]);
    expect(getState()).not.toBeNull();
    expect(getState()?.meta.lastResetAt).toBeInstanceOf(Date);
  });
});
