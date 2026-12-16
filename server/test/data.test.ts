import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiEntityInput, ApiSnapshot } from '../../src/shared/api/contract';
import { errorOf, setupApp } from './helpers';

const { sql, request } = setupApp();

async function newUser(email: string) {
  const res = await request('/api/v1/auth/signup', {
    method: 'POST',
    json: { email, password: 'uma senha bem longa' },
  });
  const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
  const as = (path: string, init: Parameters<typeof request>[1] = {}) =>
    request(path, { ...init, headers: { ...(init.headers as object), cookie } });
  return { as };
}

const expense = (over: Partial<ApiEntityInput<'variableExpenses'>> = {}) => ({
  id: 'v1',
  name: 'Mercado',
  amountCents: 4590,
  date: '2026-12-02',
  monthKey: '2026-12',
  category: 'mercado',
  paymentMethod: 'pix',
  cardId: null,
  paid: true,
  notes: '',
  deletedAt: null,
  ...over,
});

beforeEach(async () => {
  await sql`truncate users cascade`;
});

describe('dados: gravar e ler', () => {
  it('grava em lote e devolve com updated_at do servidor', async () => {
    const greg = await newUser('greg@teste.com');
    const res = await greg.as('/api/v1/data/variableExpenses', {
      method: 'PUT',
      json: { items: [expense(), expense({ id: 'v2', amountCents: 2300 })] },
    });
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as {
      items: Array<{ updatedAt: string; amountCents: number }>;
    };
    expect(items.map((item) => item.amountCents).sort()).toEqual([2300, 4590]);
    expect(Number.isNaN(Date.parse(items[0].updatedAt))).toBe(false);

    const snapshot = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(snapshot.variableExpenses).toHaveLength(2);
    expect(snapshot.variableExpenses[0]).toMatchObject({ date: '2026-12-02', monthKey: '2026-12' });
    expect(snapshot.settings).toEqual({ theme: 'light', lastBackupAt: null });
    expect(snapshot.meta.schemaVersion).toBe(7);
  });

  it('ignora o relógio do aparelho: updatedAt enviado não existe no contrato', async () => {
    const greg = await newUser('greg@teste.com');
    const res = await greg.as('/api/v1/data/variableExpenses', {
      method: 'PUT',
      json: { items: [{ ...expense(), updatedAt: '2099-01-01T00:00:00.000Z' }] },
    });
    expect(res.status).toBe(400);
  });

  it('exclusão lógica: some da lista e aparece no "o que mudou" com deletedAt', async () => {
    const greg = await newUser('greg@teste.com');
    await greg.as('/api/v1/data/variableExpenses', { method: 'PUT', json: { items: [expense()] } });
    const first = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await greg.as('/api/v1/data/variableExpenses/v1', { method: 'DELETE' })).status).toBe(
      204
    );

    const alive = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(alive.variableExpenses).toHaveLength(0);
    const changes = (await (
      await greg.as(`/api/v1/data?since=${encodeURIComponent(first.cursor)}`)
    ).json()) as ApiSnapshot;
    expect(changes.variableExpenses).toHaveLength(1);
    expect(changes.variableExpenses[0].deletedAt).not.toBeNull();
  });

  it('PUT com deletedAt exclui; com deletedAt null restaura', async () => {
    const greg = await newUser('greg@teste.com');
    const put = (deletedAt: string | null) =>
      greg.as('/api/v1/data/variableExpenses', {
        method: 'PUT',
        json: { items: [expense({ deletedAt })] },
      });
    await put(null);
    await put('2026-12-16T00:00:00.000Z');
    expect(
      ((await (await greg.as('/api/v1/data')).json()) as ApiSnapshot).variableExpenses
    ).toHaveLength(0);
    await put(null);
    expect(
      ((await (await greg.as('/api/v1/data')).json()) as ApiSnapshot).variableExpenses
    ).toHaveLength(1);
  });

  it('settings: grava tema e último backup', async () => {
    const greg = await newUser('greg@teste.com');
    const res = await greg.as('/api/v1/data/settings', {
      method: 'PUT',
      json: { theme: 'dark', lastBackupAt: '2026-12-15' },
    });
    expect(res.status).toBe(200);
    expect(await (await greg.as('/api/v1/data/settings')).json()).toEqual({
      theme: 'dark',
      lastBackupAt: '2026-12-15',
    });
  });
});

describe('dados: isolamento entre pessoas', () => {
  it('ninguém lê, altera ou apaga dado de outra pessoa', async () => {
    const greg = await newUser('greg@teste.com');
    const other = await newUser('outro@teste.com');
    await greg.as('/api/v1/data/variableExpenses', { method: 'PUT', json: { items: [expense()] } });

    const seen = (await (await other.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(seen.variableExpenses).toHaveLength(0);
    expect(
      ((await (await other.as('/api/v1/data/variableExpenses')).json()) as { items: unknown[] })
        .items
    ).toHaveLength(0);

    // Mesmo id na conta do outro cria um item dele, sem tocar no do Greg.
    await other.as('/api/v1/data/variableExpenses', {
      method: 'PUT',
      json: { items: [expense({ amountCents: 1 })] },
    });
    await other.as('/api/v1/data/variableExpenses/v1', { method: 'DELETE' });
    await other.as('/api/v1/data/reset', { method: 'POST' });

    const mine = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(mine.variableExpenses).toHaveLength(1);
    expect(mine.variableExpenses[0]).toMatchObject({ amountCents: 4590, deletedAt: null });
  });

  it('sem sessão, nenhuma rota de dados responde', async () => {
    for (const [path, method] of [
      ['/api/v1/data', 'GET'],
      ['/api/v1/data/variableExpenses', 'GET'],
      ['/api/v1/data/variableExpenses', 'PUT'],
      ['/api/v1/data/variableExpenses/v1', 'DELETE'],
      ['/api/v1/data/import', 'POST'],
      ['/api/v1/data/reset', 'POST'],
    ] as const) {
      const res = await request(path, {
        method,
        json: method === 'GET' || method === 'DELETE' ? undefined : {},
      });
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });
});

describe('dados: validação', () => {
  it('recusa valor quebrado, negativo, data inexistente e campo a mais', async () => {
    const greg = await newUser('greg@teste.com');
    for (const bad of [
      expense({ amountCents: 45.9 }),
      expense({ amountCents: -1 }),
      expense({ date: '2026-02-31' }),
      expense({ monthKey: '2026-13' }),
      { ...expense(), extra: 'x' },
    ]) {
      const res = await greg.as('/api/v1/data/variableExpenses', {
        method: 'PUT',
        json: { items: [bad] },
      });
      expect(res.status, JSON.stringify(bad)).toBe(400);
      expect((await errorOf(res)).code).toBe('invalid_request');
    }
  });

  it('recusa lote com mais de 500 itens e entidade desconhecida', async () => {
    const greg = await newUser('greg@teste.com');
    const items = Array.from({ length: 501 }, (_, index) => expense({ id: `v${index}` }));
    expect(
      (await greg.as('/api/v1/data/variableExpenses', { method: 'PUT', json: { items } })).status
    ).toBe(400);
    expect((await greg.as('/api/v1/data/users')).status).toBe(404);
  });

  it('recusa since que não é instante ISO', async () => {
    const greg = await newUser('greg@teste.com');
    expect((await greg.as("/api/v1/data?since=1' or '1'='1")).status).toBe(400);
  });
});

describe('dados: importar e apagar tudo', () => {
  const backup = {
    cards: [
      {
        id: 'nu',
        name: 'Nubank',
        color: null,
        dueDay: 12,
        closingDay: 5,
        createdOn: null,
        sortOrder: 0,
        deletedAt: null,
      },
    ],
    fixedExpenses: [],
    variableExpenses: [expense({ paymentMethod: 'cartao', cardId: 'nu' })],
    installments: [],
    revenues: [
      {
        id: 'r1',
        name: 'Salário',
        baseAmountCents: 750000,
        active: true,
        startMonth: '2026-01',
        paymentDay: 5,
        recurring: true,
        endMonth: null,
        notes: '',
        deletedAt: null,
      },
    ],
    monthOverrides: [],
    settings: { theme: 'dark' as const, lastBackupAt: null },
  };

  it('importa substituindo tudo numa transação só', async () => {
    const greg = await newUser('greg@teste.com');
    await greg.as('/api/v1/data/variableExpenses', {
      method: 'PUT',
      json: { items: [expense({ id: 'velho' })] },
    });
    expect((await greg.as('/api/v1/data/import', { method: 'POST', json: backup })).status).toBe(
      204
    );
    const data = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(data.variableExpenses.map((item) => item.id)).toEqual(['v1']);
    expect(data.revenues[0].baseAmountCents).toBe(750000);
    expect(data.settings.theme).toBe('dark');
  });

  it('importação inválida não apaga nada', async () => {
    const greg = await newUser('greg@teste.com');
    await greg.as('/api/v1/data/variableExpenses', {
      method: 'PUT',
      json: { items: [expense({ id: 'velho' })] },
    });
    const bad = { ...backup, revenues: [{ ...backup.revenues[0], baseAmountCents: -5 }] };
    expect((await greg.as('/api/v1/data/import', { method: 'POST', json: bad })).status).toBe(400);
    const data = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(data.variableExpenses.map((item) => item.id)).toEqual(['velho']);
  });

  it('apagar tudo esvazia as tabelas e marca a data', async () => {
    const greg = await newUser('greg@teste.com');
    await greg.as('/api/v1/data/import', { method: 'POST', json: backup });
    expect((await greg.as('/api/v1/data/reset', { method: 'POST' })).status).toBe(204);
    const data = (await (await greg.as('/api/v1/data')).json()) as ApiSnapshot;
    expect(data.cards).toHaveLength(0);
    expect(data.variableExpenses).toHaveLength(0);
    expect(data.meta.lastResetAt).not.toBeNull();
  });
});
