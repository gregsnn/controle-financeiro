import { afterAll } from 'vitest';
import { createApp } from '../src/app';
import type { Config } from '../src/config';
import { createDb } from '../src/db';
import type { ErrorBody } from '../src/errors';
import { silentLogger } from '../src/log';

export const ORIGIN = 'http://localhost:5173';

export const testConfig: Config = {
  port: 0,
  databaseUrl: process.env.TEST_DATABASE_URL ?? '',
  appOrigin: ORIGIN,
  cookieSecure: true,
  dbPoolMax: 5,
  trustProxy: false,
  allowedEmails: null,
  staticDir: null,
};

/** App de teste com banco real; fecha o pool ao fim do arquivo. */
export function setupApp(overrides: Partial<Config> = {}) {
  const sql = createDb(testConfig.databaseUrl, { max: 5 });
  const app = createApp({ sql, config: { ...testConfig, ...overrides }, log: silentLogger });
  afterAll(() => sql.end());

  const request = (path: string, init: RequestInit & { json?: unknown } = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has('origin')) headers.set('origin', ORIGIN);
    let body = init.body;
    if (init.json !== undefined) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(init.json);
    }
    return app.request(path, { ...init, headers, body });
  };

  return { app, sql, request };
}

/** Corpo de erro da API (formato do contrato). */
export async function errorOf(res: Response): Promise<ErrorBody['error']> {
  return ((await res.json()) as ErrorBody).error;
}
