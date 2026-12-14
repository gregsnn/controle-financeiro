import { describe, expect, it } from 'vitest';
import type { Synced, VariableExpense } from '../domain/types';
import type { FinanceRepository, FinanceSnapshot } from './financeRepository';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 14, 12, minute)).toISOString();

function expense(id: string, minute = 0, amount = 10): Synced<VariableExpense> {
  return {
    id,
    name: `Gasto ${id}`,
    amount,
    date: '2026-12-14',
    monthKey: '2026-12',
    category: 'outro',
    paymentMethod: 'pix',
    card: null,
    paid: true,
    notes: '',
    updatedAt: at(minute),
    deletedAt: null,
  };
}

function snapshot(): FinanceSnapshot {
  return {
    fixedExpenses: [],
    variableExpenses: [expense('v1'), expense('v2')],
    installments: [],
    revenues: [],
    monthOverrides: [],
    cards: [{ id: 'c1', name: 'Inter', order: 0, updatedAt: at(0), deletedAt: null }],
    settings: { theme: 'dark' },
    meta: { schemaVersion: 6, createdAt: new Date(Date.UTC(2026, 0, 1)), lastResetAt: null },
  };
}

/** Suíte de contrato: toda implementação de `FinanceRepository` deve passar. */
export function runFinanceRepositoryContract(
  name: string,
  createRepo: () => Promise<FinanceRepository>
) {
  describe(`contrato FinanceRepository: ${name}`, () => {
    it('put/list devolvem só os registros vivos por padrão', async () => {
      const repo = await createRepo();
      await repo.variableExpenses.putMany([expense('a'), expense('b')]);
      await repo.variableExpenses.put({ ...expense('c'), deletedAt: at(1) });

      const live = await repo.variableExpenses.list();
      expect(live.map((item) => item.id).sort()).toEqual(['a', 'b']);
      const all = await repo.variableExpenses.list({ includeDeleted: true });
      expect(all).toHaveLength(3);
    });

    it('put substitui pelo id (última versão vence)', async () => {
      const repo = await createRepo();
      await repo.variableExpenses.put(expense('a', 0, 10));
      await repo.variableExpenses.put(expense('a', 1, 99));
      const [item] = await repo.variableExpenses.list();
      expect(item).toMatchObject({ id: 'a', amount: 99, updatedAt: at(1) });
    });

    it('delete é lógico: grava deletedAt e updatedAt', async () => {
      const repo = await createRepo();
      await repo.variableExpenses.put(expense('a'));
      await repo.variableExpenses.delete('a', at(5));

      expect(await repo.variableExpenses.list()).toEqual([]);
      const [tombstone] = await repo.variableExpenses.list({ includeDeleted: true });
      expect(tombstone).toMatchObject({ id: 'a', deletedAt: at(5), updatedAt: at(5) });
    });

    it('list({ since }) devolve só o que mudou depois do instante', async () => {
      const repo = await createRepo();
      await repo.variableExpenses.putMany([expense('old', 0), expense('new', 10)]);
      const changed = await repo.variableExpenses.list({ since: at(5) });
      expect(changed.map((item) => item.id)).toEqual(['new']);
    });

    it('settings e meta: get devolve null sem dados e o valor depois de put', async () => {
      const repo = await createRepo();
      expect(await repo.settings.get()).toBeNull();
      await repo.settings.put({ theme: 'dark' });
      expect(await repo.settings.get()).toEqual({ theme: 'dark' });
      const meta = snapshot().meta;
      await repo.meta.put(meta);
      expect(await repo.meta.get()).toEqual(meta);
    });

    it('replaceAll troca tudo e clearAll esvazia', async () => {
      const repo = await createRepo();
      await repo.variableExpenses.put(expense('stale'));
      await repo.replaceAll(snapshot());

      expect((await repo.variableExpenses.list()).map((item) => item.id).sort()).toEqual([
        'v1',
        'v2',
      ]);
      expect(await repo.cards.list()).toHaveLength(1);
      expect(await repo.settings.get()).toEqual({ theme: 'dark' });

      await repo.clearAll();
      expect(await repo.variableExpenses.list({ includeDeleted: true })).toEqual([]);
      expect(await repo.cards.list()).toEqual([]);
      expect(await repo.settings.get()).toBeNull();
    });

    it('observe avisa com a lista viva a cada mudança', async () => {
      const repo = await createRepo();
      const seen: string[][] = [];
      const stop = repo.variableExpenses.observe((items) => {
        seen.push(items.map((item) => item.id).sort());
      });
      await repo.variableExpenses.put(expense('a'));
      await expect.poll(() => seen[seen.length - 1]).toEqual(['a']);
      stop();
    });
  });
}
