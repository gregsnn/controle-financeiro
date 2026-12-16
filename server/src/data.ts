import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import {
  API_ENTITY_NAMES,
  ENTITY_INPUTS,
  batchInput,
  importInput,
  settingsInput,
  type ApiEntityName,
  type ApiImport,
  type ApiMeta,
  type ApiSettings,
} from '../../src/shared/api/contract';
import type { AppEnv } from './app';
import type { Sql } from './db';
import { ApiError } from './errors';
import { createRateLimiter } from './rateLimit';
import { parseBody } from './validation';

const SCHEMA_VERSION = 7;
/**
 * Margem do cursor: uma transação que começou antes e terminou depois de uma busca grava
 * `updated_at` no passado. Voltar 10 s (mais que o timeout de requisição) não perde nada;
 * o cliente só recebe de novo alguns itens, e mesclar por id é idempotente.
 */
const CURSOR_MARGIN = '10 seconds';
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const snake = (name: string) => name.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);

/** Tabela e colunas de cada entidade (lista fixa: nada vindo do cliente vira SQL). */
const TABLES: Record<ApiEntityName, { table: string; columns: string[] }> = Object.fromEntries(
  API_ENTITY_NAMES.map((name) => [
    name,
    {
      table: snake(name),
      columns: Object.keys(ENTITY_INPUTS[name].shape).filter((key) => key !== 'deletedAt'),
    },
  ])
) as Record<ApiEntityName, { table: string; columns: string[] }>;

/** Lista de colunas como identificadores escapados. */
const identifiers = (sql: Sql, names: string[]) => sql(names[0], ...names.slice(1));

const isEntity = (value: string): value is ApiEntityName =>
  (API_ENTITY_NAMES as string[]).includes(value);

const sinceQuery = z.object({
  since: z.iso.datetime({ offset: true }).optional(),
  includeDeleted: z.enum(['true', 'false']).optional(),
});

function readQuery(raw: Record<string, string | undefined>) {
  const result = sinceQuery.safeParse(raw);
  if (!result.success) throw new ApiError('invalid_request', 'Parâmetros inválidos.');
  return {
    since: result.data.since ?? null,
    includeDeleted: result.data.includeDeleted === 'true',
  };
}

function listEntity(
  sql: Sql,
  userId: string,
  name: ApiEntityName,
  opts: { since: string | null; includeDeleted: boolean }
) {
  const { table, columns } = TABLES[name];
  return sql`
    select ${identifiers(sql, [...columns, 'updatedAt', 'deletedAt'])} from ${sql(table)}
    where user_id = ${userId}
      ${opts.since ? sql`and updated_at > ${opts.since}::timestamptz` : sql``}
      ${opts.includeDeleted ? sql`` : sql`and deleted_at is null`}
    order by updated_at, id`;
}

type Row = Record<string, unknown> & { deletedAt: string | null };

/**
 * Grava (insere ou atualiza) itens de uma entidade. `updated_at` é sempre o instante do
 * servidor; `deletedAt` preenchido pelo cliente vira o instante do servidor ('now' é o
 * literal do Postgres para o início da transação) e uma exclusão antiga não é reescrita.
 */
function upsert(sql: Sql, userId: string, name: ApiEntityName, items: Row[]) {
  const { table, columns } = TABLES[name];
  const rows = items.map((item) => ({
    ...Object.fromEntries(columns.map((column) => [column, item[column] ?? null])),
    userId,
    deletedAt: item.deletedAt === null ? null : 'now',
  }));
  const updates = columns
    .filter((column) => column !== 'id')
    .map((column) => `${snake(column)} = excluded.${snake(column)}`)
    .join(', ');
  return sql`
    insert into ${sql(table)} ${sql(rows, ['userId', ...columns, 'deletedAt'])}
    on conflict (user_id, id) do update set ${sql.unsafe(updates)}, updated_at = now(),
      deleted_at = case
        when excluded.deleted_at is null then null
        else coalesce(${sql(table)}.deleted_at, excluded.deleted_at)
      end
    returning ${identifiers(sql, [...columns, 'updatedAt', 'deletedAt'])}`;
}

async function readSettings(
  sql: Sql,
  userId: string
): Promise<{ settings: ApiSettings; meta: ApiMeta }> {
  const [row] = await sql<
    {
      theme: 'light' | 'dark';
      lastBackupAt: string | null;
      createdAt: string;
      lastResetAt: string | null;
    }[]
  >`
    select s.theme, s.last_backup_at, u.created_at, s.last_reset_at
    from users u join user_settings s on s.user_id = u.id
    where u.id = ${userId}`;
  if (!row) throw new ApiError('unauthorized', 'Entre na sua conta.');
  return {
    settings: { theme: row.theme, lastBackupAt: row.lastBackupAt },
    meta: { schemaVersion: SCHEMA_VERSION, createdAt: row.createdAt, lastResetAt: row.lastResetAt },
  };
}

export function dataRoutes(sql: Sql, requireUser: MiddlewareHandler<AppEnv>) {
  const routes = new Hono<AppEnv>();
  const perUser = createRateLimiter({ limit: 600, windowMs: 60_000 });
  const userOf = (c: { get(key: 'userId'): string | undefined }) => {
    const userId = c.get('userId');
    if (!userId) throw new ApiError('unauthorized', 'Entre na sua conta.');
    return userId;
  };

  routes.use('*', requireUser);
  routes.use('*', async (c, next) => {
    perUser.hit(`user:${userOf(c)}`);
    await next();
  });

  /** Tudo de uma vez (abertura do app) ou só o que mudou desde `since` (com excluídos). */
  routes.get('/', async (c) => {
    const userId = userOf(c);
    const { since } = readQuery(c.req.query());
    const opts = { since, includeDeleted: since !== null };
    const [lists, extra, [clock]] = await Promise.all([
      Promise.all(API_ENTITY_NAMES.map((name) => listEntity(sql, userId, name, opts))),
      readSettings(sql, userId),
      sql<{ cursor: string }[]>`select now() - ${CURSOR_MARGIN}::interval as cursor`,
    ]);
    return c.json({
      ...Object.fromEntries(API_ENTITY_NAMES.map((name, index) => [name, lists[index]])),
      ...extra,
      cursor: clock.cursor,
    });
  });

  routes.get('/settings', async (c) => c.json((await readSettings(sql, userOf(c))).settings));

  routes.put('/settings', async (c) => {
    const body = await parseBody(c, settingsInput);
    await sql`update user_settings set theme = ${body.theme}, last_backup_at = ${body.lastBackupAt},
      updated_at = now() where user_id = ${userOf(c)}`;
    return c.json(body);
  });

  routes.get('/meta', async (c) => c.json((await readSettings(sql, userOf(c))).meta));

  routes.post(
    '/import',
    bodyLimit({
      maxSize: MAX_IMPORT_BYTES,
      onError: () => {
        throw new ApiError('payload_too_large', 'Backup grande demais (máximo 5 MB).');
      },
    }),
    async (c) => {
      const body: ApiImport = await parseBody(c, importInput);
      const userId = userOf(c);
      await sql.begin(async (tx) => {
        await tx`set local statement_timeout = 10000`;
        for (const name of API_ENTITY_NAMES) {
          await tx`delete from ${tx(TABLES[name].table)} where user_id = ${userId}`;
          const items = body[name] as Row[];
          for (let start = 0; start < items.length; start += 1000) {
            await upsert(tx as unknown as Sql, userId, name, items.slice(start, start + 1000));
          }
        }
        await tx`update user_settings set theme = ${body.settings.theme},
          last_backup_at = ${body.settings.lastBackupAt}, updated_at = now()
          where user_id = ${userId}`;
      });
      return c.body(null, 204);
    }
  );

  routes.post('/reset', async (c) => {
    const userId = userOf(c);
    await sql.begin(async (tx) => {
      for (const name of API_ENTITY_NAMES) {
        await tx`delete from ${tx(TABLES[name].table)} where user_id = ${userId}`;
      }
      await tx`update user_settings set theme = 'light', last_backup_at = null,
        last_reset_at = now(), updated_at = now() where user_id = ${userId}`;
    });
    return c.body(null, 204);
  });

  routes.get('/:entity', async (c) => {
    const name = c.req.param('entity');
    if (!isEntity(name)) throw new ApiError('not_found', 'Rota não encontrada.');
    return c.json({ items: await listEntity(sql, userOf(c), name, readQuery(c.req.query())) });
  });

  routes.put('/:entity', async (c) => {
    const name = c.req.param('entity');
    if (!isEntity(name)) throw new ApiError('not_found', 'Rota não encontrada.');
    const body = await parseBody(c, batchInput(ENTITY_INPUTS[name]));
    const items = await upsert(sql, userOf(c), name, body.items as Row[]);
    return c.json({ items });
  });

  routes.delete('/:entity/:id', async (c) => {
    const name = c.req.param('entity');
    if (!isEntity(name)) throw new ApiError('not_found', 'Rota não encontrada.');
    const id = c.req.param('id');
    if (id.length > 64) throw new ApiError('invalid_request', 'Id inválido.');
    await sql`update ${sql(TABLES[name].table)} set deleted_at = coalesce(deleted_at, now()),
      updated_at = now() where user_id = ${userOf(c)} and id = ${id}`;
    return c.body(null, 204);
  });

  return routes;
}
