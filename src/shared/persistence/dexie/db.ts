import Dexie, { type Table, type Transaction } from 'dexie';
import { cleanLegacyRefs, type LegacyLists } from '../../domain/legacyCleanup';
import type {
  Card,
  FixedExpense,
  Installment,
  MonthOverride,
  Revenue,
  Synced,
  VariableExpense,
} from '../../domain/types';

export const FINANCE_DB_NAME = 'controle-financeiro-v2-db';

export interface KeyValueRow {
  key: string;
  value: unknown;
}

const LEGACY_TABLES = [
  'cards',
  'fixedExpenses',
  'variableExpenses',
  'installments',
  'monthOverrides',
] as const satisfies readonly (keyof LegacyLists)[];

export class FinanceDatabase extends Dexie {
  fixedExpenses!: Table<Synced<FixedExpense>, string>;
  variableExpenses!: Table<Synced<VariableExpense>, string>;
  installments!: Table<Synced<Installment>, string>;
  revenues!: Table<Synced<Revenue>, string>;
  monthOverrides!: Table<Synced<MonthOverride>, string>;
  cards!: Table<Synced<Card>, string>;
  settings!: Table<KeyValueRow, string>;
  meta!: Table<KeyValueRow, string>;

  constructor(name: string = FINANCE_DB_NAME) {
    super(name);
    // Só o formato atual. A v7 apaga a tabela de backups da v6 e limpa referências antigas.
    this.version(7)
      .stores({
        fixedExpenses: 'id,active,startMonth,endMonth,updatedAt',
        variableExpenses: 'id,monthKey,date,paymentMethod,card,paid,updatedAt',
        installments: 'id,active,startMonth,closedAt,updatedAt',
        revenues: 'id,active,startMonth,endMonth,updatedAt',
        monthOverrides: 'id,type,itemId,monthKey,updatedAt',
        cards: 'id,updatedAt',
        settings: 'key',
        meta: 'key',
        backups: null,
      })
      .upgrade(upgradeToV7);
  }
}

/** Migração v6 → v7: troca nomes de cartão pelo id e tira do settings o que não é usado. */
export async function upgradeToV7(tx: Transaction): Promise<void> {
  const lists = Object.fromEntries(
    await Promise.all(
      LEGACY_TABLES.map(async (name) => [name, await tx.table(name).toArray()] as const)
    )
  ) as unknown as LegacyLists;
  const cleaned = cleanLegacyRefs(lists);
  for (const name of LEGACY_TABLES) {
    const changed = (cleaned[name] as { id: string }[]).filter(
      (item, index) => item !== (lists[name] as { id: string }[])[index]
    );
    if (changed.length > 0) await tx.table(name).bulkPut(changed);
  }
  const settings = tx.table<KeyValueRow, string>('settings');
  await settings.bulkDelete(['cardBills', 'currentMonthKey']);
  const theme = await settings.get('theme');
  if (theme && theme.value !== 'dark' && theme.value !== 'light') {
    await settings.put({ key: 'theme', value: theme.value === 'premium' ? 'dark' : 'light' });
  }
  await tx.table('meta').put({ key: 'schemaVersion', value: 7 });
}
