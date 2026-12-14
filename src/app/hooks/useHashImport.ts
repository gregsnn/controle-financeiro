import { useEffect, useRef } from 'react';
import type { FinanceData } from '../../shared/domain/types';
import { validateBackup } from '../../shared/persistence/backup/backupValidation';
import { decodeHashToState } from '../../shared/persistence/backup/exportData';

interface UseHashImportParams {
  /** Só processa o link depois que o estado do IndexedDB foi hidratado. */
  isReady: boolean;
  /** Grava o estado importado e só resolve quando a escrita terminou. */
  onImport: (data: FinanceData) => Promise<void>;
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
 * Importa dados de um link `#import=...`: valida tudo, pede confirmação,
 * espera a gravação terminar e limpa o hash. Sem `setTimeout` nem reload.
 */
export function useHashImport({ isReady, onImport }: UseHashImportParams) {
  const handledRef = useRef(false);

  useEffect(() => {
    if (!isReady || handledRef.current) return;

    const encoded = readImportPayload(window.location.hash);
    if (encoded === null) return;
    handledRef.current = true;

    const run = async () => {
      if (!encoded) return;

      let decoded: unknown = null;
      try {
        decoded = decodeHashToState(decodeURIComponent(encoded));
      } catch (error) {
        console.error('Erro ao decodificar link:', error);
      }
      if (!decoded) {
        alert('Link de importação inválido ou expirado.');
        return;
      }

      const result = validateBackup(decoded);
      if (!result.ok) {
        console.error('Backup inválido:', result.errors);
        alert(`Link rejeitado, nada foi importado.\n${result.errors.slice(0, 5).join('\n')}`);
        return;
      }

      const confirmed = window.confirm(
        'Deseja importar os dados do link? Isso substituirá seus dados atuais.'
      );
      if (!confirmed) return;

      try {
        await onImport(result.data);
        alert('Dados importados com sucesso!');
      } catch (error) {
        console.error('Erro ao importar:', error);
        alert('Erro ao importar dados. Verifique o console (F12).');
      }
    };

    void run().finally(clearHash);
  }, [isReady, onImport]);
}
