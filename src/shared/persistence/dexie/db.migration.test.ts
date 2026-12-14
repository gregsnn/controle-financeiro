import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { createFinanceStore } from '../../state/financeStore';
import { FinanceDatabase, PRE_V6_BACKUP_ID } from './db';
import { DexieFinanceRepository } from './dexieFinanceRepository';

const V5_STORES = {
  fixedExpenses: 'id,active,startMonth,endMonth',
  variableExpenses: 'id,monthKey,date,paymentMethod,card,paid',
  installments: 'id,active,startMonth,closedAt',
  revenues: 'id,active,startMonth,endMonth',
  monthOverrides: 'id,type,itemId,monthKey',
  settings: 'key',
  meta: 'key',
};

const NOW = new Date('2026-12-14T15:00:00.000Z');

/** Dados no formato real da v5 (sem updatedAt/deletedAt, cartões dentro de settings). */
const V5_DATA = {
  fixedExpenses: [
    {
      id: 'fixed_1',
      name: 'Aluguel',
      amount: 1500,
      dueDay: 10,
      category: 'aluguel',
      paymentMethod: 'boleto',
      card: null,
      active: true,
      startMonth: '2025-01',
      endMonth: null,
      notes: '',
    },
    {
      id: 'fixed_2',
      name: 'Streaming',
      amount: 39.9,
      dueDay: 3,
      category: 'streaming',
      paymentMethod: 'cartao',
      card: 'card_inter',
      active: true,
      startMonth: '2025-06',
      endMonth: '2026-10',
      notes: '',
    },
  ],
  variableExpenses: [
    {
      id: 'var_1',
      name: 'Mercado',
      amount: 230.45,
      date: '2026-12-02',
      monthKey: '2026-12',
      category: 'outro',
      paymentMethod: 'pix',
      card: null,
      paid: true,
      notes: '',
    },
    {
      id: 'var_2',
      name: 'Ração',
      amount: 90,
      date: '2026-12-05',
      monthKey: '2026-12',
      category: 'Pet',
      paymentMethod: 'VR',
      card: null,
      paid: true,
      notes: '',
    },
  ],
  installments: [
    {
      id: 'inst_1',
      name: 'Notebook',
      totalInstallments: 10,
      currentInstallment: 1,
      installmentValue: 420,
      card: 'card_inter',
      category: 'outro',
      startMonth: '2026-05',
      active: true,
      closedAt: null,
    },
  ],
  revenues: [
    {
      id: 'rev_1',
      name: 'Salário',
      baseAmount: 7000,
      active: true,
      startMonth: '2025-01',
      endMonth: null,
      paymentDay: 5,
      recurring: true,
      notes: '',
    },
  ],
  monthOverrides: [
    {
      id: 'ovr_1',
      type: 'cardBillAmount',
      itemId: 'card_inter',
      monthKey: '2026-12',
      amount: 1234.56,
    },
    {
      id: 'ovr_2',
      type: 'fixedExpensePayment',
      itemId: 'fixed_1',
      monthKey: '2026-12',
      paid: true,
    },
  ],
  settings: [
    { key: 'theme', value: 'premium' },
    { key: 'currentMonthKey', value: '2026-12' },
    {
      key: 'cardBills',
      value: [
        { id: 'card_nu', name: 'Nubank', color: '#820ad1', dueDay: 15, closingDay: 8 },
        { id: 'card_inter', name: 'Inter', dueDay: 10 },
      ],
    },
  ],
  meta: [
    { key: 'schemaVersion', value: 5 },
    { key: 'createdAt', value: new Date('2025-01-01T12:00:00.000Z') },
    { key: 'lastResetAt', value: null },
  ],
};

type Row = Record<string, unknown>;
const ENTITY_TABLES = [
  'fixedExpenses',
  'variableExpenses',
  'installments',
  'revenues',
  'monthOverrides',
] as const;

let counter = 0;
const openDbs: Dexie[] = [];

async function createV5Database(data: Record<string, unknown[]> = V5_DATA): Promise<string> {
  const name = `migration-test-${counter++}`;
  const legacy = new Dexie(name);
  legacy.version(5).stores(V5_STORES);
  await legacy.open();
  for (const [table, rows] of Object.entries(data)) {
    await legacy.table(table).bulkPut(rows as Row[]);
  }
  legacy.close();
  return name;
}

function sumAmounts(rows: Row[]): number {
  return rows.reduce(
    (total, row) => total + Number(row.amount ?? row.installmentValue ?? row.baseAmount ?? 0),
    0
  );
}

afterEach(() => {
  openDbs.splice(0).forEach((db) => db.close());
});

describe('migração Dexie v5 → v6', () => {
  it('preserva contagem e soma de valores por tabela, com updatedAt/deletedAt', async () => {
    const name = await createV5Database();
    const db = new FinanceDatabase(name, () => NOW);
    openDbs.push(db);
    await db.open();

    expect(db.verno).toBe(6);
    for (const table of ENTITY_TABLES) {
      const before = V5_DATA[table] as Row[];
      const after = (await db.table(table).toArray()) as Row[];
      expect(after).toHaveLength(before.length);
      expect(sumAmounts(after)).toBeCloseTo(sumAmounts(before), 2);
      after.forEach((row) => {
        expect(row.updatedAt).toBe(NOW.toISOString());
        expect(row.deletedAt).toBeNull();
      });
      // Nenhum campo original se perde.
      before.forEach((row) => {
        expect(after.find((migrated) => migrated.id === row.id)).toMatchObject(row);
      });
    }
  });

  it('move settings.cardBills para a tabela cards, na mesma ordem, e converte o tema', async () => {
    const name = await createV5Database();
    const db = new FinanceDatabase(name, () => NOW);
    openDbs.push(db);
    await db.open();

    const cards = await db.cards.toArray();
    expect(cards.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))).toEqual([
      {
        id: 'card_nu',
        name: 'Nubank',
        color: '#820ad1',
        dueDay: 15,
        closingDay: 8,
        order: 0,
        updatedAt: NOW.toISOString(),
        deletedAt: null,
      },
      {
        id: 'card_inter',
        name: 'Inter',
        dueDay: 10,
        order: 1,
        updatedAt: NOW.toISOString(),
        deletedAt: null,
      },
    ]);

    const settings = await db.settings.toArray();
    expect(settings).toEqual([{ key: 'theme', value: 'dark' }]);
    const meta = Object.fromEntries((await db.meta.toArray()).map((row) => [row.key, row.value]));
    expect(meta.schemaVersion).toBe(6);
    expect(meta.createdAt).toEqual(new Date('2025-01-01T12:00:00.000Z'));
  });

  it('guarda o snapshot completo pre-v6 em backups', async () => {
    const name = await createV5Database();
    const db = new FinanceDatabase(name, () => NOW);
    openDbs.push(db);
    await db.open();

    const backup = await db.backups.get(PRE_V6_BACKUP_ID);
    expect(backup?.createdAt).toBe(NOW.toISOString());
    for (const [table, rows] of Object.entries(V5_DATA)) {
      expect(backup?.tables[table]).toHaveLength(rows.length);
    }
    expect(backup?.tables.settings).toContainEqual({ key: 'theme', value: 'premium' });
    expect(backup?.tables.fixedExpenses).toEqual(
      expect.arrayContaining(V5_DATA.fixedExpenses.map((row) => expect.objectContaining(row)))
    );
  });

  it('tema "default" vira light; faturas em formato objeto viram overrides do mês', async () => {
    const name = await createV5Database({
      ...V5_DATA,
      monthOverrides: [],
      settings: [
        { key: 'theme', value: 'default' },
        { key: 'currentMonthKey', value: '2026-11' },
        { key: 'cardBills', value: { nubank: 'R$ 500,00', inter: 300, vazio: '' } },
      ],
    });
    const db = new FinanceDatabase(name, () => NOW);
    openDbs.push(db);
    await db.open();

    expect(await db.settings.toArray()).toEqual([{ key: 'theme', value: 'light' }]);
    expect(await db.cards.count()).toBe(0);
    const overrides = await db.monthOverrides.toArray();
    expect(
      overrides.map((o) => [o.type, o.itemId, o.monthKey, o.amount, o.deletedAt]).sort()
    ).toEqual([
      ['cardBillAmount', 'inter', '2026-11', 300, null],
      ['cardBillAmount', 'nubank', '2026-11', 500, null],
    ]);
  });

  it('o store hidrata os dados migrados sem perda', async () => {
    const name = await createV5Database();
    const db = new FinanceDatabase(name, () => NOW);
    openDbs.push(db);
    const store = createFinanceStore(new DexieFinanceRepository(db), { now: () => NOW });
    await store.actions.hydrate();

    const { status, data } = store.getState();
    expect(status).toBe('ready');
    expect(data.fixedExpenses).toHaveLength(2);
    expect(data.variableExpenses.map((item) => item.paymentMethod).sort()).toEqual(['VR', 'pix']);
    expect(data.cards.map((card) => card.id)).toEqual(['card_nu', 'card_inter']);
    expect(data.settings.theme).toBe('dark');
    expect(data.monthOverrides).toHaveLength(2);
  });

  it('banco novo (sem dados) abre direto na v6', async () => {
    const db = new FinanceDatabase(`migration-test-${counter++}`, () => NOW);
    openDbs.push(db);
    await db.open();
    expect(db.verno).toBe(6);
    // Sem dados antigos não há upgrade, então não há snapshot.
    expect(await db.backups.get(PRE_V6_BACKUP_ID)).toBeUndefined();
  });
});
