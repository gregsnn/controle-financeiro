import { useEffect, useRef } from 'react';
import type { FinanceData } from '../../shared/domain/types';
import {
  NOT_A_BACKUP,
  validateBackup,
  type BackupSummary,
} from '../../shared/persistence/backup/backupValidation';
import { decodeHashToState } from '../../shared/persistence/backup/exportData';
import { t } from '../i18n';

interface UseHashImportParams {
  /** Só processa o link depois que o estado do IndexedDB foi hidratado. */
  isReady: boolean;
  /** Backup válido: o shell mostra o resumo e pede confirmação antes de gravar. */
  onValid: (data: FinanceData, summary: BackupSummary) => void;
  onError: (message: string) => void;
}

function readImportPayload(hash: string): string | null {
  if (!hash.includes('import=')) return null;
  return hash.split('import=')[1]?.split('&')[0] ?? '';
}

function clearHash() {
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}`);
}

/**
 * Lê um link `#import=...`: decodifica, valida tudo e entrega o backup para o shell
 * confirmar. Limpa o hash em seguida. Sem `setTimeout`, reload nem `alert`.
 */
export function useHashImport({ isReady, onValid, onError }: UseHashImportParams) {
  const handledRef = useRef(false);

  useEffect(() => {
    if (!isReady || handledRef.current) return;
    const encoded = readImportPayload(window.location.hash);
    if (encoded === null) return;
    handledRef.current = true;
    clearHash();

    let decoded: unknown = null;
    try {
      decoded = encoded ? decodeHashToState(decodeURIComponent(encoded)) : null;
    } catch (error) {
      console.error('Erro ao decodificar link:', error);
    }
    if (!decoded) {
      onError(t('import.invalidLink'));
      return;
    }
    const result = validateBackup(decoded);
    if (!result.ok) {
      console.error('Backup inválido:', result.errors);
      onError(
        result.errors[0] === NOT_A_BACKUP
          ? t('import.notBackup')
          : t('import.rejected', { reason: result.errors[0] ?? '' })
      );
      return;
    }
    onValid(result.data, result.summary);
  }, [isReady, onValid, onError]);
}
