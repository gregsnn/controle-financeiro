import type { FinanceData } from '../../shared/domain/types';
import { toLocalDate } from '../../shared/lib/dates';
import { t } from '../i18n';

/** Dias sem backup a partir dos quais o menu lembra (USO-22). */
export const BACKUP_REMINDER_DAYS = 30;

const dayNumber = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, date) / 86_400_000);
};

export interface BackupStatus {
  /** Linha do item "Baixar backup" ("Último backup há 12 dias"). */
  hint: string;
  /** Mais de 30 dias sem backup, com dados para perder: o menu mostra o lembrete. */
  due: boolean;
}

/**
 * Situação do backup (USO-22). Sem backup registrado (dados e backups antigos), conta a
 * partir do início do uso (`meta.createdAt`).
 */
export function backupStatus(data: FinanceData, today: string): BackupStatus {
  const last = data.settings.lastBackupAt;
  const hasData =
    data.variableExpenses.length +
      data.fixedExpenses.length +
      data.revenues.length +
      data.installments.length +
      data.cards.length >
    0;
  const created = data.meta.createdAt instanceof Date ? data.meta.createdAt : new Date();
  const since = last ?? toLocalDate(Number.isNaN(created.getTime()) ? new Date() : created);
  const days = Math.max(0, dayNumber(today) - dayNumber(since));
  const hint = !last
    ? t('backup.never')
    : days === 0
      ? t('backup.today')
      : days === 1
        ? t('backup.yesterday')
        : t('backup.daysAgo', { days });
  return { hint, due: hasData && days > BACKUP_REMINDER_DAYS };
}
