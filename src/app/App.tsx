import { useCallback, useEffect, useState } from 'react';
import { CaptureSheet, captureBarLabels } from '../features/capture';
import { CardsScreen } from '../features/cards';
import { CommitmentsScreen } from '../features/commitments';
import { EntriesScreen, FixedCommitments } from '../features/expenses';
import { InstallmentCommitments } from '../features/installments';
import { RevenueCommitments } from '../features/revenues';
import { TodayScreen } from '../features/today';
import type { FinanceData } from '../shared/domain/types';
import {
  BackupValidationError,
  importFinanceBackupFile,
} from '../shared/persistence/backup/backupValidation';
import { downloadJSON, generateExportLink } from '../shared/persistence/backup/exportData';
import { useFinanceSelector, useFinanceStore, useThemeSync } from '../shared/state/hooks';
import { selectStatus } from '../shared/state/selectors';
import { ConfirmModal } from '../shared/ui/modals';
import { showToast, ToastHost } from '../shared/ui/Toast';
import { CaptureBar } from './components/CaptureBar';
import { LoadingScreen } from './components/LoadingScreen';
import { Shell } from './components/Shell';
import { useHashImport } from './hooks/useHashImport';
import { t } from './i18n';
import { DESTINATIONS, useRoute, type RouteId } from './navigation';

/**
 * Shell do app: carga, navegação por hash, captura (Ctrl/Cmd+K) e menu de backup.
 * Cada tela assina só as fatias do store que usa; só a tela atual fica montada.
 */
export default function App() {
  const store = useFinanceStore();
  const status = useFinanceSelector(selectStatus);
  const { route, navigate, replace } = useRoute();
  // `#/compromissos?novo=receita` abre o formulário uma vez: depois de aberto, o parâmetro
  // sai da URL para que recarregar a página não o abra de novo.
  const pendingNew =
    status === 'ready' && route.id === 'compromissos' ? route.params.novo : undefined;
  useEffect(() => {
    if (pendingNew) replace('compromissos');
  }, [pendingNew, replace]);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [photoRequest, setPhotoRequest] = useState(0);
  const [pendingImport, setPendingImport] = useState<FinanceData | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  useThemeSync();

  // 2.4.2: o título da página acompanha a tela atual.
  useEffect(() => {
    const destination = DESTINATIONS.find((item) => item.id === route.id);
    document.title = destination ? `${t(destination.labelKey)} · ${t('app.name')}` : t('app.name');
  }, [route.id]);

  const notify = useCallback((text: string) => showToast({ text }), []);

  useHashImport({ isReady: status === 'ready', onValid: setPendingImport, onError: notify });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCaptureOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (status === 'error') {
    return (
      <div className="app-fallback">
        <p role="alert">{t('app.loadError')}</p>
      </div>
    );
  }

  if (status !== 'ready') return <LoadingScreen />;

  const menu = {
    onExport: async () => {
      try {
        const link = await generateExportLink(store.getState().data, store.actions.flush);
        const copied = await navigator.clipboard
          ?.writeText(link)
          .then(() => true)
          .catch(() => false);
        if (copied) notify(t('export.copied'));
        else window.prompt(t('export.manual'), link);
      } catch (error) {
        console.error('Erro ao exportar:', error);
        notify(t('export.failed'));
      }
    },
    onDownload: () => {
      void downloadJSON(store.getState().data, store.actions.flush);
    },
    onImportFile: async (file: File) => {
      try {
        setPendingImport(await importFinanceBackupFile(file));
      } catch (error) {
        const reason = error instanceof BackupValidationError ? (error.errors[0] ?? '') : '';
        notify(reason ? t('import.rejected', { reason }) : t('import.invalidFile'));
      }
    },
    onReset: () => setConfirmReset(true),
  };

  const goTo = (id: RouteId, params?: Record<string, string>) => {
    navigate(id, params);
    window.scrollTo?.({ top: 0 });
  };

  const screen = (() => {
    switch (route.id) {
      case 'lancamentos':
        return <EntriesScreen />;
      case 'compromissos':
        return (
          <CommitmentsScreen
            initialSegment={route.params.novo === 'receita' ? 'receitas' : undefined}
            fixed={<FixedCommitments />}
            installments={<InstallmentCommitments />}
            revenues={<RevenueCommitments autoCreate={route.params.novo === 'receita'} />}
          />
        );
      case 'cartoes':
        return <CardsScreen />;
      default:
        return (
          <TodayScreen
            onAddRevenue={() => goTo('compromissos', { novo: 'receita' })}
            onOpenCards={() => goTo('cartoes')}
            onOpenCommitments={() => goTo('compromissos')}
          />
        );
    }
  })();

  return (
    <>
      <Shell
        route={route.id}
        onNavigate={goTo}
        menu={menu}
        captureBar={(variant) => (
          <CaptureBar
            {...captureBarLabels(variant)}
            onOpen={() => setCaptureOpen(true)}
            onPhoto={() => {
              setCaptureOpen(true);
              setPhotoRequest((value) => value + 1);
            }}
          />
        )}
      >
        {screen}
      </Shell>

      <CaptureSheet
        open={captureOpen}
        photoRequest={photoRequest}
        onClose={() => setCaptureOpen(false)}
      />

      <ConfirmModal
        open={pendingImport !== null}
        title={t('import.confirmTitle')}
        message={t('import.confirmMessage')}
        confirmLabel={t('import.confirm')}
        cancelLabel={t('import.cancel')}
        onCancel={() => setPendingImport(null)}
        onConfirm={async () => {
          const data = pendingImport;
          setPendingImport(null);
          if (!data) return;
          try {
            await store.actions.importBackup(data);
            notify(t('import.done'));
          } catch (error) {
            console.error('Erro ao importar:', error);
            notify(t('import.failed'));
          }
        }}
      />

      <ConfirmModal
        open={confirmReset}
        title={t('reset.title')}
        message={t('reset.message')}
        confirmLabel={t('reset.confirm')}
        cancelLabel={t('reset.cancel')}
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          setConfirmReset(false);
          await store.actions.reset();
          notify(t('reset.done'));
        }}
      />

      <ToastHost />
    </>
  );
}
