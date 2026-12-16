import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { FinanceDatabase } from './db';

const V6_STORES = {
  fixedExpenses: 'id,active,startMonth,endMonth,updatedAt',
  variableExpenses: 'id,monthKey,date,paymentMethod,card,paid,updatedAt',
  installments: 'id,active,startMonth,closedAt,updatedAt',
  revenues: 'id,active,startMonth,endMonth,updatedAt',
  monthOverrides: 'id,type,itemId,monthKey,updatedAt',
  cards: 'id,updatedAt',
  settings: 'key',
  meta: 'key',
  backups: 'id',
};

const AT = '2026-12-01T10:00:00.000Z';
const sync = { updatedAt: AT, deletedAt: null };
const openDbs: Dexie[] = [];
let counter = 0;

async function createV6Database(): Promise<string> {
  const name = `migration-v7-${counter++}`;
  const db = new Dexie(name);
  db.version(6).stores(V6_STORES);
  await db.open();
  await db.table('cards').bulkPut([{ id: 'card_nu', name: 'Nubank', order: 0, ...sync }]);
  await db.table('variableExpenses').bulkPut([
    {
      id: 'v1',
      name: 'Mercado',
      amount: 45.9,
      date: '2026-12-02',
      monthKey: '2026-12',
      category: 'mercado',
      paymentMethod: 'nubank',
      card: null,
      paid: false,
      notes: '',
      ...sync,
    },
    {
      id: 'v2',
      name: 'Uber',
      amount: 23,
      date: '2026-12-03',
      monthKey: '2026-12',
      category: 'transporte',
      paymentMethod: 'pix',
      card: null,
      paid: true,
      notes: '',
      ...sync,
    },
  ]);
  await db.table('installments').bulkPut([
    {
      id: 'i1',
      name: 'TV',
      totalInstallments: 10,
      currentInstallment: 1,
      installmentValue: 120,
      card: 'Nubank',
      category: 'casa',
      startMonth: '2026-12',
      active: true,
      closedAt: null,
      ...sync,
    },
  ]);
  await db.table('monthOverrides').bulkPut([
    {
      id: 'o1',
      type: 'cardBillAmount',
      itemId: 'nubank',
      monthKey: '2026-12',
      amount: 900,
      ...sync,
    },
  ]);
  await db.table('settings').bulkPut([
    { key: 'theme', value: 'premium' },
    { key: 'cardBills', value: [] },
  ]);
  await db.table('backups').put({ id: 'pre-v6', createdAt: AT, tables: {} });
  db.close();
  return name;
}

afterEach(() => {
  openDbs.splice(0).forEach((db) => db.close());
});

describe('migração Dexie v6 → v7', () => {
  it('troca nomes de cartão pelo id e apaga o que não é mais usado', async () => {
    const db = new FinanceDatabase(await createV6Database());
    openDbs.push(db);
    await db.open();

    expect(db.verno).toBe(7);
    expect(db.tables.map((table) => table.name)).not.toContain('backups');
    expect(await db.variableExpenses.get('v1')).toMatchObject({
      paymentMethod: 'cartao',
      card: 'card_nu',
      amount: 45.9,
    });
    expect(await db.variableExpenses.get('v2')).toMatchObject({ paymentMethod: 'pix', card: null });
    expect((await db.installments.get('i1'))?.card).toBe('card_nu');
    expect((await db.monthOverrides.get('o1'))?.itemId).toBe('card_nu');
    expect(await db.settings.get('theme')).toEqual({ key: 'theme', value: 'dark' });
    expect(await db.settings.get('cardBills')).toBeUndefined();
    expect(await db.meta.get('schemaVersion')).toEqual({ key: 'schemaVersion', value: 7 });
  });

  it('abre um banco novo direto na v7', async () => {
    const db = new FinanceDatabase(`migration-v7-new-${counter++}`);
    openDbs.push(db);
    await db.open();
    expect(db.verno).toBe(7);
    expect(await db.cards.count()).toBe(0);
  });
});
