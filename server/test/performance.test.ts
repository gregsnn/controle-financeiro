import { describe, expect, it } from 'vitest';
import { setupApp } from './helpers';

const { request } = setupApp();

const p95 = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];

async function timed(run: () => Response | Promise<Response>, times: number) {
  const durations: number[] = [];
  for (let i = 0; i < times; i++) {
    const started = performance.now();
    const res = await run();
    expect(res.status).toBeLessThan(300);
    await res.arrayBuffer();
    durations.push(performance.now() - started);
  }
  return p95(durations);
}

describe('velocidade (meta: p95 < 200 ms com um ano de dados)', () => {
  it('abrir o app e gravar um gasto', async () => {
    const res = await request('/api/v1/auth/signup', {
      method: 'POST',
      json: { email: 'carga@teste.com', password: 'uma senha bem longa' },
    });
    const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
    const as = (path: string, init: Parameters<typeof request>[1] = {}) =>
      request(path, { ...init, headers: { cookie } });

    // Um ano de uso intenso: ~5 gastos por dia, fixas, parcelas, receitas e ajustes.
    const expenses = Array.from({ length: 1800 }, (_, index) => {
      const month = String((index % 12) + 1).padStart(2, '0');
      return {
        id: `v${index}`,
        name: `Gasto ${index}`,
        amountCents: 1000 + index,
        date: `2026-${month}-${String((index % 28) + 1).padStart(2, '0')}`,
        monthKey: `2026-${month}`,
        category: 'mercado',
        paymentMethod: 'pix',
        cardId: null,
        paid: true,
        notes: '',
        deletedAt: null,
      };
    });
    for (let start = 0; start < expenses.length; start += 500) {
      await as('/api/v1/data/variableExpenses', {
        method: 'PUT',
        json: { items: expenses.slice(start, start + 500) },
      });
    }
    const overrides = Array.from({ length: 600 }, (_, index) => ({
      id: `o${index}`,
      type: 'fixedExpensePayment',
      itemId: `f${index % 30}`,
      monthKey: `2026-${String((index % 12) + 1).padStart(2, '0')}`,
      amountCents: null,
      name: null,
      hidden: null,
      paid: true,
      deletedAt: null,
    }));
    await as('/api/v1/data/monthOverrides', {
      method: 'PUT',
      json: { items: overrides.slice(0, 500) },
    });
    await as('/api/v1/data/monthOverrides', {
      method: 'PUT',
      json: { items: overrides.slice(500) },
    });

    const open = await timed(() => as('/api/v1/data'), 30);
    const save = await timed(
      () => as('/api/v1/data/variableExpenses', { method: 'PUT', json: { items: [expenses[0]] } }),
      30
    );
    console.log(`p95 abrir: ${open.toFixed(1)} ms · p95 gravar: ${save.toFixed(1)} ms`);
    expect(open).toBeLessThan(200);
    expect(save).toBeLessThan(200);
  });
});
