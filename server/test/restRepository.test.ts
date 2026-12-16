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
