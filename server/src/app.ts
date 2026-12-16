import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { timeout } from 'hono/timeout';
import type { Config } from './config';
import type { Sql } from './db';
import { authRoutes, requireUser } from './auth';
import { dataRoutes } from './data';
import { ApiError, STATUS, type ErrorBody } from './errors';
import { createLogger, type Logger } from './log';
import { createRateLimiter } from './rateLimit';

export interface AppEnv {
  Variables: { requestId: string; clientIp: string; userId?: string };
}

export interface AppDeps {
  sql: Sql;
  config: Config;
  log?: Logger;
}

export const MAX_BODY_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 8000;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const JSDELIVR = 'https://cdn.jsdelivr.net';
/** Arquivos com hash no nome (o Vite troca o nome a cada mudança): cache de um ano. */
const IMMUTABLE = 'public, max-age=31536000, immutable';

/** SQLSTATE do Postgres ou código da biblioteca (QUEUE_TIMEOUT, CONNECT_TIMEOUT...). */
function dbErrorCode(err: unknown): string | null {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}
const INVALID_DATA_CODES = new Set(['23514', '23502', '22P02', '22007', '22008', '22001', '22003']);
const UNAVAILABLE_CODES = new Set([
  'QUEUE_TIMEOUT',
  'CONNECT_TIMEOUT',
  'CONNECTION_CLOSED',
  'CONNECTION_ENDED',
  'CONNECTION_DESTROYED',
  'ECONNREFUSED',
  '53300',
  '57P01',
]);

function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    // O proxy acrescenta o IP de quem chamou no fim da lista; o resto pode ser forjado.
    const forwarded = c.req.header('x-forwarded-for')?.split(',').pop()?.trim();
    if (forwarded) return forwarded;
  }
  try {
    return getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

export function createApp({ sql, config, log = createLogger() }: AppDeps) {
  const app = new Hono<AppEnv>();
  const perIp = createRateLimiter({ limit: 300, windowMs: 60_000 });

  // Id da requisição e uma linha de log por requisição (sem corpo, sem query string).
  app.use('*', async (c, next) => {
    const started = performance.now();
    const requestId = crypto.randomUUID();
    c.set('requestId', requestId);
    c.set('clientIp', clientIp(c, config.trustProxy));
    c.header('X-Request-Id', requestId);
    await next();
    log.info('request', {
      requestId,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - started),
      userId: c.get('userId'),
    });
  });

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        // Fonte Geist (Google Fonts) e o leitor de recibos (tesseract.js baixa o motor e os
        // dados de idioma do jsDelivr na primeira foto).
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", JSDELIVR],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        workerSrc: ["'self'", 'blob:', JSDELIVR],
        connectSrc: ["'self'", JSDELIVR, 'https://tessdata.projectnaptha.com'],
        manifestSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
      },
      strictTransportSecurity: config.cookieSecure ? 'max-age=31536000; includeSubDomains' : false,
      xFrameOptions: 'DENY',
      referrerPolicy: 'no-referrer',
    })
  );

  app.use('/api/*', timeout(REQUEST_TIMEOUT_MS));

  app.use('/api/*', async (c, next) => {
    perIp.hit(`ip:${c.get('clientIp')}`);
    // CSRF: escrita só vinda do próprio app (o cookie já é SameSite=Lax; isto é a 2ª barreira).
    if (!SAFE_METHODS.has(c.req.method)) {
      const origin = c.req.header('origin');
      if (origin !== config.appOrigin) {
        throw new ApiError('forbidden', 'Origem não permitida.');
      }
    }
    c.header('Cache-Control', 'no-store');
    await next();
  });

  const globalBodyLimit = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new ApiError('payload_too_large', 'Corpo da requisição grande demais.');
    },
  });
  app.use('/api/*', async (c, next) => {
    // A importação tem limite próprio (5 MB) na rota dela.
    if (c.req.path === '/api/v1/data/import') return next();
    return globalBodyLimit(c, next);
  });

  app.get('/api/v1/health', async (c) => {
    try {
      await sql`select 1`;
    } catch {
      throw new ApiError('unavailable', 'Banco indisponível.');
    }
    return c.json({ ok: true });
  });

  app.route('/api/v1/auth', authRoutes(sql, config));
  app.route('/api/v1/data', dataRoutes(sql, requireUser(sql, config)));

  if (config.staticDir) {
    const root = config.staticDir;
    const cacheFor = (path: string) => (path.includes('/assets/') ? IMMUTABLE : 'no-cache');
    const isApi = (c: Context) => c.req.path === '/api' || c.req.path.startsWith('/api/');
    const files = serveStatic({
      root,
      onFound: (path, c) => {
        c.header('Cache-Control', cacheFor(path));
      },
    });
    // Navegação do app (`/`, `/qualquer-coisa`): sempre o index.html, que nunca fica em cache.
    const page = serveStatic({
      root,
      path: 'index.html',
      onFound: (_path, c) => {
        c.header('Cache-Control', 'no-cache');
      },
    });
    app.on(['GET', 'HEAD'], '*', async (c, next) => (isApi(c) ? next() : files(c, next)));
    app.on(['GET', 'HEAD'], '*', async (c, next) => (isApi(c) ? next() : page(c, next)));
  }

  app.notFound((c) => {
    const body: ErrorBody = {
      error: { code: 'not_found', message: 'Rota não encontrada.', requestId: c.get('requestId') },
    };
    return c.json(body, 404);
  });

  app.onError((err, c) => {
    const requestId = c.get('requestId');
    let apiError: ApiError;
    if (err instanceof ApiError) {
      apiError = err;
    } else if (err instanceof HTTPException && err.status === 504) {
      apiError = new ApiError('timeout', 'A requisição demorou demais.');
    } else if (dbErrorCode(err) && INVALID_DATA_CODES.has(dbErrorCode(err) ?? '')) {
      // Regra do banco recusou (check, not null, data inválida): erro de quem mandou.
      apiError = new ApiError('invalid_request', 'Dados inválidos.');
    } else if (dbErrorCode(err) === '57014' || dbErrorCode(err) === 'QUERY_TIMEOUT') {
      apiError = new ApiError('timeout', 'A requisição demorou demais.');
    } else if (UNAVAILABLE_CODES.has(dbErrorCode(err) ?? '')) {
      apiError = new ApiError('unavailable', 'Banco indisponível. Tente de novo em instantes.', {
        retryAfter: 5,
      });
    } else {
      // Erro inesperado: detalhe só no log, nunca para o cliente.
      log.error('unhandled', { requestId, error: err instanceof Error ? err.stack : String(err) });
      apiError = new ApiError('internal', 'Erro interno. Tente de novo.');
    }
    if (apiError.retryAfter) c.header('Retry-After', String(apiError.retryAfter));
    const body: ErrorBody = {
      error: {
        code: apiError.code,
        message: apiError.message,
        ...(apiError.details === undefined ? {} : { details: apiError.details }),
        requestId,
      },
    };
    return c.json(body, STATUS[apiError.code]);
  });

  return app;
}
