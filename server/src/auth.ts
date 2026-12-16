import { createHash, randomBytes } from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { AppEnv } from './app';
import type { Config } from './config';
import type { Sql } from './db';
import { ApiError } from './errors';
import { hashPassword, verifyPassword } from './passwords';
import { parseBody } from './validation';

const SESSION_DAYS = 30;
const LOGIN_WINDOW = '15 minutes';
const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 20;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'e-mail inválido');
// Limite de tamanho: senha gigante faria o hash demorar de propósito.
const password = z.string().min(10, 'a senha precisa de pelo menos 10 caracteres').max(128);

const credentials = z.object({ email, password: z.string().min(1).max(128) });
const signupBody = z.object({ email, password });
const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export function cookieName(config: Config): string {
  // `__Host-`: o navegador só aceita com Secure, Path=/ e sem Domain (não vaza para subdomínios).
  return config.cookieSecure ? '__Host-cf_session' : 'cf_session';
}

async function startSession(c: Context, sql: Sql, config: Config, userId: string) {
  const token = randomBytes(32).toString('base64url');
  await sql`
    insert into sessions (token_hash, user_id, expires_at)
    values (${sha256(token)}, ${userId}, now() + ${`${SESSION_DAYS} days`}::interval)`;
  setCookie(c, cookieName(config), token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** Exige sessão válida; renova o prazo no máximo uma vez por dia. */
export function requireUser(sql: Sql, config: Config): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, cookieName(config));
    if (!token || token.length > 100) throw new ApiError('unauthorized', 'Entre na sua conta.');
    const tokenHash = sha256(token);
    const [session] = await sql<{ userId: string; stale: boolean }[]>`
      select user_id, last_seen_at < now() - interval '1 day' as stale
      from sessions where token_hash = ${tokenHash} and expires_at > now()`;
    const userId = session?.userId;
    if (session?.stale) {
      await sql`update sessions set last_seen_at = now(),
        expires_at = now() + ${`${SESSION_DAYS} days`}::interval
        where token_hash = ${tokenHash}`;
    }
    if (!userId) {
      deleteCookie(c, cookieName(config), { path: '/', secure: config.cookieSecure });
      throw new ApiError('unauthorized', 'Sessão expirada. Entre de novo.');
    }
    c.set('userId', userId);
    await next();
  };
}

async function tooManyFails(sql: Sql, emailKey: string, ipKey: string): Promise<boolean> {
  const [row] = await sql<{ byEmail: number; byIp: number }[]>`
    select
      count(*) filter (where key = ${emailKey})::int as by_email,
      count(*) filter (where key = ${ipKey})::int as by_ip
    from login_attempts
    where key in (${emailKey}, ${ipKey})
      and attempted_at > now() - ${LOGIN_WINDOW}::interval`;
  return row.byEmail >= MAX_FAILS_PER_EMAIL || row.byIp >= MAX_FAILS_PER_IP;
}

/** Apaga sessões vencidas e tentativas antigas (roda de hora em hora). */
export async function cleanupAuth(sql: Sql): Promise<void> {
  await sql`delete from sessions where expires_at < now()`;
  await sql`delete from login_attempts where attempted_at < now() - interval '1 day'`;
}

export function authRoutes(sql: Sql, config: Config) {
  const routes = new Hono<AppEnv>();
  const loginFailed = () => new ApiError('unauthorized', 'E-mail ou senha incorretos.');

  routes.post('/signup', async (c) => {
    const body = await parseBody(c, signupBody);
    if (config.allowedEmails && !config.allowedEmails.includes(body.email)) {
      throw new ApiError('forbidden', 'Cadastro fechado para este e-mail.');
    }
    if (body.password.toLowerCase() === body.email) {
      throw new ApiError('invalid_request', 'A senha não pode ser o próprio e-mail.');
    }
    const passwordHash = await hashPassword(body.password);
    const [user] = await sql<{ id: string; email: string }[]>`
      insert into users (email, password_hash) values (${body.email}, ${passwordHash})
      on conflict (email) do nothing
      returning id, email`;
    if (!user) throw new ApiError('conflict', 'Já existe uma conta com este e-mail.');
    await sql`insert into user_settings (user_id) values (${user.id})`;
    await startSession(c, sql, config, user.id);
    return c.json({ user }, 201);
  });

  routes.post('/login', async (c) => {
    const body = await parseBody(c, credentials);
    const emailKey = `email:${body.email}`;
    const ipKey = `ip:${c.get('clientIp')}`;
    if (await tooManyFails(sql, emailKey, ipKey)) {
      throw new ApiError('rate_limited', 'Muitas tentativas. Espere 15 minutos e tente de novo.', {
        retryAfter: 900,
      });
    }
    const [user] = await sql<{ id: string; email: string; passwordHash: string }[]>`
      select id, email, password_hash from users where email = ${body.email}`;
    const ok = await verifyPassword(user?.passwordHash ?? null, body.password);
    if (!user || !ok) {
      await sql`insert into login_attempts (key) values (${emailKey}), (${ipKey})`;
      throw loginFailed();
    }
    await sql`delete from login_attempts where key = ${emailKey}`;
    await startSession(c, sql, config, user.id);
    return c.json({ user: { id: user.id, email: user.email } });
  });

  routes.post('/logout', async (c) => {
    const token = getCookie(c, cookieName(config));
    if (token && token.length <= 100) {
      await sql`delete from sessions where token_hash = ${sha256(token)}`;
    }
    deleteCookie(c, cookieName(config), { path: '/', secure: config.cookieSecure });
    return c.body(null, 204);
  });

  routes.get('/me', requireUser(sql, config), async (c) => {
    const [user] = await sql<{ id: string; email: string }[]>`
      select id, email from users where id = ${c.get('userId') ?? ''}`;
    if (!user) throw new ApiError('unauthorized', 'Entre na sua conta.');
    return c.json({ user });
  });

  routes.post('/password', requireUser(sql, config), async (c) => {
    const body = await parseBody(c, changePasswordBody);
    const userId = c.get('userId') ?? '';
    const [user] = await sql<{ passwordHash: string }[]>`
      select password_hash from users where id = ${userId}`;
    if (!(await verifyPassword(user?.passwordHash ?? null, body.currentPassword))) {
      throw new ApiError('unauthorized', 'Senha atual incorreta.');
    }
    const passwordHash = await hashPassword(body.newPassword);
    await sql.begin(async (tx) => {
      await tx`update users set password_hash = ${passwordHash}, password_changed_at = now()
        where id = ${userId}`;
      // Trocar a senha derruba todas as sessões, inclusive em outros aparelhos.
      await tx`delete from sessions where user_id = ${userId}`;
    });
    await startSession(c, sql, config, userId);
    return c.body(null, 204);
  });

  return routes;
}
