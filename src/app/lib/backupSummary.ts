import type { BackupSummary } from '../../shared/persistence/backup/backupValidation';
import { getDateFormat } from '../../shared/lib/format/intl';
import { t, type AppMessageKey } from '../i18n';

const KINDS = ['variableExpenses', 'fixedExpenses', 'revenues', 'installments', 'cards'] as const;

/** "12 gastos, 5 fixas, 2 receitas e 3 cartões" (só o que o backup tem). */
export function backupItemsText(summary: BackupSummary): string {
  const parts = KINDS.filter((kind) => summary[kind] > 0).map((kind) =>
    t(`import.count.${kind}.${summary[kind] === 1 ? 'one' : 'other'}` as AppMessageKey, {
      n: summary[kind],
    })
  );
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')}${t('import.and')}${parts[parts.length - 1]}`;
}

/** Primeira frase da confirmação: de quando é o backup e o que ele traz. */
export function backupSummaryText(summary: BackupSummary): string {
  const items = backupItemsText(summary);
  if (!items) return t('import.summaryEmpty');
  if (!summary.exportedAt) return t('import.summary', { items });
  const date = getDateFormat({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(summary.exportedAt)
  );
  return t('import.summaryDated', { date, items });
}

/** Aviso depois de importar, repetindo as contagens. */
export function backupDoneText(summary: BackupSummary): string {
  const items = backupItemsText(summary);
  return items ? t('import.done', { items }) : t('import.doneEmpty');
}

const TABLE_KEYS = new Set([
  'fixedExpenses',
  'variableExpenses',
  'installments',
  'revenues',
  'monthOverrides',
  'cards',
]);

function fieldKind(field: string): 'amount' | 'day' | 'date' | 'month' | 'other' {
  if (/amount|value|installments/i.test(field)) return 'amount';
  if (/day$/i.test(field)) return 'day';
  if (field === 'date') return 'date';
  if (/month|closedAt/i.test(field)) return 'month';
  return 'other';
}

/**
 * Erro de importação em linguagem de gente (USO-21): o validador fala em
 * `fixedExpenses[0].amount: número finito`; a pessoa lê "valor inválido numa conta fixa".
 */
export function importErrorText(reason: string, notBackup: string): string {
  if (!reason || reason === notBackup || /^(arquivo|backup):/.test(reason)) {
    return t('import.notBackup');
  }
  const match = /^(\w+)(?:\[\d+\])?(?:\.(\w+))?:/.exec(reason);
  const table = match?.[1] ?? '';
  if (!TABLE_KEYS.has(table)) return t('import.broken');
  const field = match?.[2];
  const where = t(`import.where.${table}` as AppMessageKey);
  const what = t(`import.what.${field ? fieldKind(field) : 'list'}` as AppMessageKey);
  return t('import.brokenDetail', { what, where });
}
