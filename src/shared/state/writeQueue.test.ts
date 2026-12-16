import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Synced, VariableExpense } from '../domain/types';
import { InMemoryFinanceRepository } from '../persistence/memory/inMemoryFinanceRepository';
import { createWriteQueue, installLifecycleFlush } from './writeQueue';

const item = (id: string, amount: number): Synced<VariableExpense> => ({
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
  deletedAt: null,
});

describe('writeQueue', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('coalesce por entidade:id e só o item alterado chega a put, após o debounce', async () => {
    vi.useFakeTimers();
    const repo = new InMemoryFinanceRepository();
    const putMany = vi.spyOn(repo.variableExpenses, 'putMany');
    const fixedPut = vi.spyOn(repo.fixedExpenses, 'putMany');
    const queue = createWriteQueue(repo, 250);

    queue.put('variableExpenses', item('a', 1));
    queue.put('variableExpenses', item('a', 2));
    queue.put('variableExpenses', item('b', 3));
    await vi.advanceTimersByTimeAsync(200);
    expect(putMany).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);
    await queue.flush();
    expect(putMany).toHaveBeenCalledTimes(1);
    expect(putMany).toHaveBeenCalledWith([item('a', 2), item('b', 3)]);
    expect(fixedPut).not.toHaveBeenCalled();
  });

  it('cancel descarta o pendente; run serializa depois das escritas em curso', async () => {
    const repo = new InMemoryFinanceRepository();
    const order: string[] = [];
    vi.spyOn(repo.variableExpenses, 'putMany').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push('put');
    });
    const queue = createWriteQueue(repo, 250);

    queue.put('variableExpenses', item('discarded', 1));
    queue.cancel();
    await queue.flush();
    expect(order).toEqual([]);

    queue.put('variableExpenses', item('kept', 1));
    const flushing = queue.flush();
    await queue.run(async () => {
      order.push('run');
    });
    await flushing;
    expect(order).toEqual(['put', 'run']);
  });

  it('falha: recoloca o lote no pendente sem sobrescrever versão mais nova e expõe o erro', async () => {
    const repo = new InMemoryFinanceRepository();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const queue = createWriteQueue(repo, 250);
    const putMany = vi.spyOn(repo.variableExpenses, 'putMany');
    putMany.mockImplementationOnce(async () => {
      // Edição mais nova chega enquanto o lote antigo falha.
      queue.put('variableExpenses', item('a', 2));
      throw new Error('quota');
    });
    const onChange = vi.fn();
    queue.subscribe(onChange);

    queue.put('variableExpenses', item('a', 1));
    queue.put('variableExpenses', item('b', 5));
    queue.putSettings({ theme: 'dark' });
    await queue.flush();
    expect(queue.getError()).toBeInstanceOf(Error);
    expect(onChange).toHaveBeenCalledTimes(1);

    await queue.flush();
    expect(putMany).toHaveBeenLastCalledWith([item('a', 2), item('b', 5)]);
    expect(queue.getError()).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(await repo.variableExpenses.list()).toEqual([item('a', 2), item('b', 5)]);
    expect(await repo.settings.get()).toEqual({ theme: 'dark' });
  });

  it('depois de falhar, tenta de novo sozinha', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const repo = new InMemoryFinanceRepository();
    const putMany = vi.spyOn(repo.variableExpenses, 'putMany');
    putMany.mockRejectedValueOnce(new Error('quota'));
    const queue = createWriteQueue(repo, 250, 1000);

    queue.put('variableExpenses', item('a', 1));
    await vi.advanceTimersByTimeAsync(250);
    expect(queue.getError()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    expect(putMany).toHaveBeenCalledTimes(2);
    expect(queue.getError()).toBeNull();
  });

  it('settings e meta também são coalescidos', async () => {
    const repo = new InMemoryFinanceRepository();
    const putSettings = vi.spyOn(repo.settings, 'put');
    const queue = createWriteQueue(repo, 250);
    queue.putSettings({ theme: 'dark' });
    queue.putSettings({ theme: 'light' });
    await queue.flush();
    expect(putSettings).toHaveBeenCalledTimes(1);
    expect(putSettings).toHaveBeenCalledWith({ theme: 'light' });
  });

  it('flush automático em visibilitychange (hidden) e pagehide, registrado uma vez', async () => {
    const repo = new InMemoryFinanceRepository();
    const queue = createWriteQueue(repo, 60_000);
    const flush = vi.spyOn(queue, 'flush');
    const uninstall = installLifecycleFlush(queue);
    const second = installLifecycleFlush(queue);

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(flush).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event('pagehide'));
    expect(flush).toHaveBeenCalledTimes(2);

    second();
    uninstall();
    window.dispatchEvent(new Event('pagehide'));
    expect(flush).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });
});

describe('writeQueue no modo com servidor', () => {
  const memoryStorage = () => {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    };
  };

  it('isUnsaved/hasUnsavedSettings acompanham o que ainda não gravou', async () => {
    const repo = new InMemoryFinanceRepository();
    const queue = createWriteQueue(repo, 10_000);
    queue.put('variableExpenses', item('a', 1));
    queue.putSettings({ theme: 'dark' });
    expect(queue.isUnsaved('variableExpenses', 'a')).toBe(true);
    expect(queue.isUnsaved('variableExpenses', 'b')).toBe(false);
    expect(queue.hasUnsavedSettings()).toBe(true);
    await queue.flush();
    expect(queue.isUnsaved('variableExpenses', 'a')).toBe(false);
    expect(queue.hasUnsavedSettings()).toBe(false);
  });

  it('close guarda o pendente no diário da conta e para de gravar; recover regrava tudo', async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const repo = new InMemoryFinanceRepository();
    const putMany = vi.spyOn(repo.variableExpenses, 'putMany');
    const options = { journalStorage: storage, journalKey: 'conta-1', recoverOverwrite: true };
    const queue = createWriteQueue(repo, 250, 5000, options);
    queue.put('variableExpenses', item('a', 1));
    queue.close();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(putMany).not.toHaveBeenCalled();
    expect(storage.map.has('conta-1')).toBe(true);
    expect(storage.map.has('cf.pendingWrites.v1')).toBe(false);

    // O servidor tem uma versão com `updatedAt` "mais novo" (relógio dele): regrava mesmo assim.
    await repo.variableExpenses.put({ ...item('a', 0), updatedAt: '2099-01-01T00:00:00.000Z' });
    putMany.mockClear();
    await createWriteQueue(repo, 250, 5000, options).recover?.();
    expect(putMany).toHaveBeenCalledWith([item('a', 1)]);
    expect(storage.map.has('conta-1')).toBe(false);
  });
});
