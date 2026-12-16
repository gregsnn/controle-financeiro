import { describe, expect, it } from 'vitest';
import { runFinanceRepositoryContract } from '../../src/shared/persistence/financeRepository.contract';
import { createApiClient } from '../../src/shared/persistence/rest/apiClient';
import { RestFinanceRepository } from '../../src/shared/persistence/rest/restFinanceRepository';
import { ORIGIN, setupApp } from './helpers';

const { app } = setupApp();
let counter = 0;

/** Repositório do app falando com a API de verdade (sem rede: app.request), uma conta por teste. */
async function createRepo() {
  const signup = await app.request('/api/v1/auth/signup', {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `contrato${counter++}@teste.com`,
      password: 'uma senha bem longa',
    }),
  });
  const cookie = signup.headers.get('set-cookie')?.split(';')[0] ?? '';
  const api = createApiClient({
    baseUrl: '/api/v1',
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set('cookie', cookie);
      headers.set('origin', ORIGIN);
      return app.request(input, { ...init, headers, signal: undefined });
    },
  });
  return new RestFinanceRepository(api);
}

runFinanceRepositoryContract('REST (API + Postgres)', createRepo);

describe('RestFinanceRepository.pull (sincronização entre aparelhos)', () => {
  const expense = (id: string, amount: number) => ({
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
    updatedAt: '2000-01-01T00:00:00.000Z',
    deletedAt: null,
  });

  it('sem since traz tudo (sem excluídos); com since, só o que mudou, com excluídos', async () => {
    const repo = await createRepo();
    await repo.variableExpenses.putMany([expense('a', 10.5), expense('b', 20)]);
    const first = await repo.pull(null);
    expect(first.lists.variableExpenses.map((item) => item.id).sort()).toEqual(['a', 'b']);
    expect(first.lists.variableExpenses.find((item) => item.id === 'a')?.amount).toBe(10.5);
    expect(first.settings?.theme).toBe('light');
    expect(first.meta?.schemaVersion).toBe(7);

    // O cursor tem margem de segurança: com `since` antigo, tudo que mudou depois volta.
    await repo.variableExpenses.delete('b');
    const changes = await repo.pull(new Date(Date.now() - 60_000).toISOString());
    const b = changes.lists.variableExpenses.find((item) => item.id === 'b');
    expect(b?.deletedAt).toBeTruthy();
    expect(typeof changes.cursor).toBe('string');
  });
});
