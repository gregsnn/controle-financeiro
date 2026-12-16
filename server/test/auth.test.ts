import { beforeEach, describe, expect, it } from 'vitest';
import { errorOf, setupApp } from './helpers';

const { sql, request } = setupApp();
const PASSWORD = 'uma senha bem longa';

const cookieOf = (res: Response) => res.headers.get('set-cookie')?.split(';')[0] ?? '';

async function signup(email = 'greg@teste.com', password = PASSWORD) {
  return request('/api/v1/auth/signup', { method: 'POST', json: { email, password } });
}

async function login(email: string, password: string) {
  return request('/api/v1/auth/login', { method: 'POST', json: { email, password } });
}

beforeEach(async () => {
  await sql`truncate users, sessions, login_attempts cascade`;
});

describe('cadastro e entrada', () => {
  it('cria a conta, abre a sessão e responde /me', async () => {
    const res = await signup('  Greg@Teste.com ');
    expect(res.status).toBe(201);
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^__Host-cf_session=/);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/Secure/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    expect(setCookie).toMatch(/Path=\//);

    const me = await request('/api/v1/auth/me', { headers: { cookie: cookieOf(res) } });
    expect(me.status).toBe(200);
    expect(((await me.json()) as { user: { email: string } }).user.email).toBe('greg@teste.com');
  });

  it('nunca guarda a senha nem o token: só argon2id e sha-256', async () => {
    const res = await signup();
    const token = cookieOf(res).split('=')[1];
    const [user] = await sql<{ passwordHash: string }[]>`select password_hash from users`;
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(user.passwordHash).not.toContain(PASSWORD);
    const dump = JSON.stringify(await sql`select encode(token_hash, 'hex') as h from sessions`);
    expect(dump).not.toContain(token);
    expect(JSON.stringify(await res.clone().json())).not.toContain('password');
  });

  it('recusa senha curta, e-mail inválido e e-mail repetido', async () => {
    expect((await signup('greg@teste.com', 'curta')).status).toBe(400);
    expect((await signup('sem-arroba', PASSWORD)).status).toBe(400);
    expect((await signup()).status).toBe(201);
    const repeated = await signup();
    expect(repeated.status).toBe(409);
    expect((await errorOf(repeated)).code).toBe('conflict');
  });

  it('erro de validação não ecoa a senha', async () => {
    const res = await signup('greg@teste.com', 'x'.repeat(200));
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain('x'.repeat(200));
  });

  it('com ALLOWED_EMAILS, só quem está na lista cria conta', async () => {
    const { request: closed } = setupApp({ allowedEmails: ['greg@teste.com'] });
    const other = await closed('/api/v1/auth/signup', {
      method: 'POST',
      json: { email: 'outro@teste.com', password: PASSWORD },
    });
    expect(other.status).toBe(403);
  });

  it('entra com a senha certa e dá a mesma mensagem para e-mail ou senha errados', async () => {
    await signup();
    const ok = await login('greg@teste.com', PASSWORD);
    expect(ok.status).toBe(200);
    const wrongPassword = await errorOf(await login('greg@teste.com', 'senha errada!!'));
    const wrongEmail = await errorOf(await login('ninguem@teste.com', PASSWORD));
    expect(wrongPassword.message).toBe(wrongEmail.message);
    expect(wrongPassword.code).toBe('unauthorized');
  });

  it('bloqueia o e-mail depois de 5 erros em 15 minutos, mesmo com a senha certa', async () => {
    await signup();
    for (let i = 0; i < 5; i++) await login('greg@teste.com', 'senha errada!!');
    const blocked = await login('greg@teste.com', PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('900');
  });
});

describe('sessão', () => {
  it('sem cookie ou com cookie inventado: 401', async () => {
    expect((await request('/api/v1/auth/me')).status).toBe(401);
    const fake = await request('/api/v1/auth/me', {
      headers: { cookie: '__Host-cf_session=inventado' },
    });
    expect(fake.status).toBe(401);
  });

  it('sair apaga a sessão no servidor', async () => {
    const cookie = cookieOf(await signup());
    expect(
      (await request('/api/v1/auth/logout', { method: 'POST', headers: { cookie } })).status
    ).toBe(204);
    expect((await request('/api/v1/auth/me', { headers: { cookie } })).status).toBe(401);
  });

  it('sessão vencida não vale', async () => {
    const cookie = cookieOf(await signup());
    await sql`update sessions set expires_at = now() - interval '1 second'`;
    expect((await request('/api/v1/auth/me', { headers: { cookie } })).status).toBe(401);
  });

  it('trocar a senha derruba as outras sessões e exige a senha atual', async () => {
    const first = cookieOf(await signup());
    const second = cookieOf(await login('greg@teste.com', PASSWORD));
    const wrong = await request('/api/v1/auth/password', {
      method: 'POST',
      headers: { cookie: first },
      json: { currentPassword: 'errada', newPassword: 'outra senha comprida' },
    });
    expect(wrong.status).toBe(401);
    const changed = await request('/api/v1/auth/password', {
      method: 'POST',
      headers: { cookie: first },
      json: { currentPassword: PASSWORD, newPassword: 'outra senha comprida' },
    });
    expect(changed.status).toBe(204);
    expect((await request('/api/v1/auth/me', { headers: { cookie: first } })).status).toBe(401);
    expect((await request('/api/v1/auth/me', { headers: { cookie: second } })).status).toBe(401);
    const fresh = cookieOf(changed);
    expect((await request('/api/v1/auth/me', { headers: { cookie: fresh } })).status).toBe(200);
    expect((await login('greg@teste.com', 'outra senha comprida')).status).toBe(200);
  });
});
