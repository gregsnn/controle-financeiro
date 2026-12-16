import { describe, expect, it } from 'vitest';
import { errorOf, setupApp } from './helpers';

const { request } = setupApp();

describe('API: base', () => {
  it('health responde com o banco no ar', async () => {
    const res = await request('/api/v1/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('manda os cabeçalhos de segurança', async () => {
    const res = await request('/api/v1/health');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('rota inexistente devolve o erro no formato do contrato', async () => {
    const res = await request('/api/v1/nada');
    expect(res.status).toBe(404);
    const error = await errorOf(res);
    expect(error.code).toBe('not_found');
    expect(typeof error.requestId).toBe('string');
  });

  it('recusa escrita vinda de outra origem (CSRF)', async () => {
    const res = await request('/api/v1/health', {
      method: 'POST',
      headers: { origin: 'https://site-malicioso.example' },
    });
    expect(res.status).toBe(403);
    expect((await errorOf(res)).code).toBe('forbidden');
  });

  it('recusa corpo maior que 1 MB', async () => {
    const res = await request('/api/v1/health', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'x'.repeat(1024 * 1024 + 10),
    });
    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe('payload_too_large');
  });

  it('limita rajadas por IP (300 por minuto)', async () => {
    const { request: burst } = setupApp();
    const statuses: number[] = [];
    for (let i = 0; i < 301; i++) statuses.push((await burst('/api/v1/nada')).status);
    expect(statuses.slice(0, 300).every((status) => status === 404)).toBe(true);
    const last = await burst('/api/v1/nada');
    expect(last.status).toBe(429);
    expect(last.headers.get('retry-after')).toMatch(/^\d+$/);
  });
});

describe('banco: regras no próprio Postgres', () => {
  const { sql } = setupApp();

  it('recusa valor negativo, mês inválido e dia fora de 1..31', async () => {
    const [user] = await sql<{ id: string }[]>`
      insert into users (email, password_hash) values ('regras@teste.com', 'x') returning id`;
    const insert = (cents: number, month: string, day: number) => sql`
      insert into fixed_expenses (user_id, id, name, amount_cents, due_day, category,
        payment_method, start_month)
      values (${user.id}, ${crypto.randomUUID()}, 'Aluguel', ${cents}, ${day}, 'casa', 'pix', ${month})`;

    await expect(insert(150000, '2026-12', 10)).resolves.toBeDefined();
    await expect(insert(-1, '2026-12', 10)).rejects.toThrow(/cents/);
    await expect(insert(100, '2026-13', 10)).rejects.toThrow(/month_key/);
    await expect(insert(100, '2026-12', 32)).rejects.toThrow(/day_of_month/);
  });

  it('devolve centavos como número, datas como texto e instantes em ISO', async () => {
    const [row] = await sql<{ cents: number; day: string; at: string }[]>`
      select 4590::bigint as cents, '2026-12-16'::date as day,
        '2026-12-16T02:00:00Z'::timestamptz as at`;
    expect(row).toEqual({ cents: 4590, day: '2026-12-16', at: '2026-12-16T02:00:00.000Z' });
  });

  it('corta consulta que passa de 2 s', async () => {
    await expect(sql`select pg_sleep(3)`).rejects.toThrow(/statement timeout/);
  });
});
