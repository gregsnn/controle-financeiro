import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import { createApp } from './app';
import { cleanupAuth } from './auth';
import { loadConfig } from './config';
import { createDb } from './db';
import { createLogger } from './log';
import { migrate } from './migrate';

const config = loadConfig();
const log = createLogger();
const sql = createDb(config.databaseUrl, { max: config.dbPoolMax });

const applied = await migrate(sql);
if (applied.length > 0) log.info('migrations', { applied });

const server = serve({ fetch: createApp({ sql, config, log }).fetch, port: config.port }, (info) =>
  log.info('listening', { port: info.port })
);
// Conexões presas não seguram o servidor: corta cabeçalhos lentos e requisições longas.
(server as Server).headersTimeout = 10_000;
(server as Server).requestTimeout = 15_000;

const cleanup = setInterval(
  () =>
    void cleanupAuth(sql).catch((error: unknown) => log.error('cleanup', { error: String(error) })),
  60 * 60 * 1000
);
cleanup.unref();

const shutdown = () => {
  server.close(() => void sql.end({ timeout: 5 }).then(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
