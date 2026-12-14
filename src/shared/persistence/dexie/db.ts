import Dexie, { type Table, type Transaction } from 'dexie';
import type {
  Card,
  FixedExpense,
  Installment,
  MonthOverride,
  Revenue,
  Synced,
  VariableExpense,
} from '../../domain/types';
import { legacyCardBillOverrides, migrateTheme, normalizeCards } from '../../domain/migrations';
import { toMonthKey } from '../../lib/dates';

export const FINANCE_DB_NAME = 'controle-financeiro-v2-db';
export const PRE_V6_BACKUP_ID = 'pre-v6';

export interface KeyValueRow {
  key: string;
  value: unknown;
}

export interface BackupRow {
  id: string;
  createdAt: string;
  /** Conteúdo bruto de cada tabela antes da migração. */
  tables: Record<string, unknown[]>;
}

const LEGACY_STORES = {
  fixedExpenses: 'id,active,startMonth,endMonth',
  variableExpenses: 'id,monthKey,date,paymentMethod,card,paid',
  installments: 'id,active,startMonth,closedAt',
  revenues: 'id,active,startMonth,endMonth',
  monthOverrides: 'id,type,itemId,monthKey',
  settings: 'key',
  meta: 'key',
};

/** Tabelas de entidades com `updatedAt`/`deletedAt` a partir da v6. */
export const ENTITY_TABLES = [
  'fixedExpenses',
  'variableExpenses',
  'installments',
  'revenues',
  'monthOverrides',
  'cards',
] as const;

/** Tabelas que existiam até a v5 (entram no snapshot `pre-v6`). */
const V5_TABLES = Object.keys(LEGACY_STORES);

export class FinanceDatabase extends Dexie {
  fixedExpenses!: Table<Synced<FixedExpense>, string>;
  variableExpenses!: Table<Synced<VariableExpense>, string>;
  installments!: Table<Synced<Installment>, string>;
  revenues!: Table<Synced<Revenue>, string>;
  monthOverrides!: Table<Synced<MonthOverride>, string>;
  cards!: Table<Synced<Card>, string>;
  settings!: Table<KeyValueRow, string>;
  meta!: Table<KeyValueRow, string>;
  backups!: Table<BackupRow, string>;

  constructor(name: string = FINANCE_DB_NAME, now: () => Date = () => new Date()) {
    super(name);
    // Versões antigas mantidas para o Dexie saber migrar qualquer banco existente.
    this.version(1).stores(LEGACY_STORES);
    // Versão 2 removida (tabela importedTransactions descontinuada).
    this.version(3).stores(LEGACY_STORES);
    this.version(5).stores(LEGACY_STORES);

    this.version(6)
      .stores({
        fixedExpenses: 'id,active,startMonth,endMonth,updatedAt',
        variableExpenses: 'id,monthKey,date,paymentMethod,card,paid,updatedAt',
        installments: 'id,active,startMonth,closedAt,updatedAt',
        revenues: 'id,active,startMonth,endMonth,updatedAt',
        monthOverrides: 'id,type,itemId,monthKey,updatedAt',
        cards: 'id,updatedAt',
        settings: 'key',
        meta: 'key',
        backups: 'id',
      })
      .upgrade((tx) => upgradeToV6(tx, now()));
  }
}

/**
 * Migração v5 → v6, toda dentro da transação de upgrade: qualquer erro aborta
 * e o banco continua em v5, sem perda.
 * 1) snapshot de todas as tabelas em `backups['pre-v6']`;
 * 2) `updatedAt ??= now` e `deletedAt ??= null` em todas as entidades;
 * 3) `settings.cardBills` → tabela `cards` (a chave sai de settings);
 * 4) tema `'premium'` → `'dark'`, senão `'light'`.
 */
export async function upgradeToV6(tx: Transaction, now: Date): Promise<void> {
  const nowIso = now.toISOString();

  const tables: Record<string, unknown[]> = {};
  for (const name of V5_TABLES) {
    tables[name] = await tx.table(name).toArray();
  }
  await tx.table('backups').put({ id: PRE_V6_BACKUP_ID, createdAt: nowIso, tables });

  const settingsTable = tx.table<KeyValueRow, string>('settings');
  const settingsRows = await settingsTable.toArray();
  const settings = Object.fromEntries(settingsRows.map((row) => [row.key, row.value]));

  const cards = normalizeCards(settings.cardBills);
  if (cards.length > 0) await tx.table('cards').bulkPut(cards);

  const overrides = (await tx.table('monthOverrides').toArray()) as MonthOverride[];
  const targetMonth =
    typeof settings.currentMonthKey === 'string' && /^\d{4}-\d{2}$/.test(settings.currentMonthKey)
      ? settings.currentMonthKey
      : toMonthKey(now);
  const legacyOverrides = legacyCardBillOverrides(settings.cardBills, overrides, targetMonth);
  if (legacyOverrides.length > 0) await tx.table('monthOverrides').bulkPut(legacyOverrides);

  await settingsTable.bulkDelete(['cardBills', 'currentMonthKey']);
  await settingsTable.put({ key: 'theme', value: migrateTheme(settings.theme) });

  for (const name of ENTITY_TABLES) {
    await tx
      .table(name)
      .toCollection()
      .modify((item: { updatedAt?: string; deletedAt?: string | null }) => {
        item.updatedAt ??= nowIso;
        item.deletedAt ??= null;
      });
  }

  await tx.table('meta').put({ key: 'schemaVersion', value: 6 });
}
