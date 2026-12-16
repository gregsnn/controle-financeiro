import { useCallback, useEffect, useRef, useState } from 'react';
import { CaptureSheet, captureBarLabels, suggestExpenseCategory } from '../features/capture';
import { CardsScreen } from '../features/cards';
import { EntriesScreen, ExpenseCreateModal, type ExpenseFormPrefill } from '../features/expenses';
import { RevenueCreateModal } from '../features/revenues';
import { useSession } from '../features/auth';
import { TodayScreen } from '../features/today';
import type { FinanceData } from '../shared/domain/types';
import {
  BackupValidationError,
  importFinanceBackupFile,
  NOT_A_BACKUP,
  type BackupSummary,
  type ValidBackup,
} from '../shared/persistence/backup/backupValidation';
import { downloadJSON, generateExportLink } from '../shared/persistence/backup/exportData';
import { useFinanceSelector, useFinanceStore, useThemeSync } from '../shared/state/hooks';
import { selectStatus } from '../shared/state/selectors';
import { useIsDesktop } from '../shared/ui/hooks/useMediaQuery';
import { ConfirmModal, isAnyModalOpen } from '../shared/ui/modals';
import { showToast, ToastHost } from '../shared/ui/Toast';
import { CaptureBar } from './components/CaptureBar';
import { CommitmentsRoute } from './components/CommitmentsRoute';
import { LoadingScreen } from './components/LoadingScreen';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Shell } from './components/Shell';
import { useHashImport } from './hooks/useHashImport';
import { t } from './i18n';
import { backupDoneText, backupSummaryText, importErrorText } from './lib/backupSummary';
import { backupStatus } from './lib/backupReminder';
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
  // `#/cartoes?novo=Nubank` (cartão citado no Anotar e não cadastrado) abre o cadastro uma vez.
  const pendingCard =
    status === 'ready' && route.id === 'cartoes'
      ? (route.params.novo ?? route.params.criar)
      : undefined;
  useEffect(() => {
    if (pendingCard) replace('cartoes');
  }, [pendingCard, replace]);
  const [captureOpen, setCaptureOpen] = useState(false);
  // TELAS-11: "Adicionar receita" de Hoje abre por cima de Hoje, que já mostra o resultado.
  const [revenueOpen, setRevenueOpen] = useState(false);
  // TELAS-09: "preencher campo a campo" do Anotar abre o formulário completo de gasto.
  const [manualExpense, setManualExpense] = useState<ExpenseFormPrefill | null>(null);
  const [photoRequest, setPhotoRequest] = useState(0);
  const [pendingImport, setPendingImport] = useState<ValidBackup | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const session = useSession();
  // USO-22: quando foi o último backup, e o lembrete depois de 30 dias.
  const backupHint = useFinanceSelector((state) => backupStatus(state.data, state.today).hint);
  const backupDue = useFinanceSelector((state) => backupStatus(state.data, state.today).due);
  useThemeSync();

  // 2.4.2: o título da página acompanha a tela atual.
  useEffect(() => {
    const destination = DESTINATIONS.find((item) => item.id === route.id);
    document.title = destination ? `${t(destination.labelKey)} · ${t('app.name')}` : t('app.name');
  }, [route.id]);

  const notify = useCallback((text: string) => showToast({ text }), []);

  const onValidLink = useCallback(
    (data: FinanceData, summary: BackupSummary) => setPendingImport({ data, summary }),
    []
  );
  useHashImport({ isReady: status === 'ready', onValid: onValidLink, onError: notify });

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        // Com outro diálogo aberto (um formulário pela metade), o Anotar não abre por cima
        // dele: um Esc fecharia os dois e o que foi digitado se perderia (TELAS-18).
        if (isAnyModalOpen()) return;
        setCaptureOpen(true);
        return;
      }
      // USO-24: atalhos de uma tecla, só fora de campos de texto, de diálogos e de controles
      // que já usam as setas (abas, opções, menu).
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (isAnyModalOpen() || store.getState().status !== 'ready') return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
          target.closest('[role="tablist"], [role="radiogroup"], [role="menu"], [role="listbox"]'))
      ) {
        return;
      }
      const screenIndex = ['1', '2', '3', '4'].indexOf(event.key);
      if (screenIndex >= 0) {
        event.preventDefault();
        navigateRef.current(DESTINATIONS[screenIndex].id);
        window.scrollTo?.({ top: 0 });
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        store.actions.changeMonth(event.key === 'ArrowLeft' ? -1 : 1);
      } else if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [store]);

  if (status === 'error') {
    return (
      <div className="app-fallback">
        <p role="alert">{t(session ? 'app.loadErrorServer' : 'app.loadError')}</p>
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
    onDownload: async () => {
      try {
        const { data, today } = store.getState();
        const file = await downloadJSON(data, store.actions.flush, today);
        store.actions.markBackup(today);
        notify(t('backup.saved', { file }));
      } catch (error) {
        console.error('Erro ao baixar o backup:', error);
        notify(t('backup.failed'));
      }
    },
    backup: { hint: backupHint, due: backupDue },
    onShortcuts: isDesktop ? () => setShortcutsOpen(true) : undefined,
    onImportFile: async (file: File) => {
      try {
        setPendingImport(await importFinanceBackupFile(file));
      } catch (error) {
        const reason = error instanceof BackupValidationError ? (error.errors[0] ?? '') : '';
        notify(
          error instanceof BackupValidationError
            ? importErrorText(reason, NOT_A_BACKUP)
            : t('import.invalidFile')
        );
      }
    },
    onReset: () => setConfirmReset(true),
    account: session ? { email: session.user.email, onLogout: session.logout } : undefined,
  };

  const goTo = (id: RouteId, params?: Record<string, string>) => {
    navigate(id, params);
    window.scrollTo?.({ top: 0 });
  };

  const screen = (() => {
    switch (route.id) {
      case 'lancamentos':
        return (
          <EntriesScreen
            key={route.params.dia ?? ''}
            focusDate={route.params.dia}
            onOpenCapture={() => setCaptureOpen(true)}
            onOpenCommitment={(itemId) => goTo('compromissos', { item: itemId })}
          />
        );
      case 'compromissos':
        return (
          <CommitmentsRoute
            key={route.params.item ?? ''}
            focusId={route.params.item}
            create={route.params.novo}
            onOpenBill={(cardId) => goTo('cartoes', { cartao: cardId })}
          />
        );
      case 'cartoes':
        return (
          <CardsScreen
            focusCardId={route.params.cartao}
            newCardName={route.params.novo}
            startCreate={route.params.criar === '1'}
          />
        );
      default:
        return (
          <TodayScreen
            onAddRevenue={() => setRevenueOpen(true)}
            onOpenCapture={() => setCaptureOpen(true)}
            onOpenCards={(cardId) => goTo('cartoes', cardId ? { cartao: cardId } : {})}
            onOpenCommitments={(itemId) => goTo('compromissos', itemId ? { item: itemId } : {})}
            onAddFixed={() => goTo('compromissos', { novo: 'fixa' })}
            onAddCard={() => goTo('cartoes', { criar: '1' })}
            onOpenDay={(date) => navigate('lancamentos', { dia: date })}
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
        onAddCard={(name) => {
          setCaptureOpen(false);
          goTo('cartoes', { novo: name });
        }}
        onManual={(prefill) => {
          setCaptureOpen(false);
          setManualExpense(prefill);
        }}
      />

      <ExpenseCreateModal
        prefill={manualExpense}
        onClose={() => setManualExpense(null)}
        suggestCategory={suggestExpenseCategory}
      />

      <RevenueCreateModal open={revenueOpen} onClose={() => setRevenueOpen(false)} />

      <ConfirmModal
        open={pendingImport !== null}
        title={t('import.confirmTitle')}
        message={
          pendingImport
            ? t('import.confirmMessage', { summary: backupSummaryText(pendingImport.summary) })
            : ''
        }
        confirmLabel={t('import.confirm')}
        cancelLabel={t('import.cancel')}
        onCancel={() => setPendingImport(null)}
        onConfirm={async () => {
          const backup = pendingImport;
          setPendingImport(null);
          if (!backup) return;
          try {
            await store.actions.importBackup(backup.data);
            notify(backupDoneText(backup.summary));
          } catch (error) {
            console.error('Erro ao importar:', error);
            notify(t('import.failed'));
          }
        }}
      />

      <ConfirmModal
        open={confirmReset}
        title={t('reset.title')}
        message={t(session ? 'reset.messageServer' : 'reset.message')}
        confirmLabel={t('reset.confirm')}
        cancelLabel={t('reset.cancel')}
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          setConfirmReset(false);
          await store.actions.reset();
          notify(t('reset.done'));
        }}
      />

      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <ToastHost />
    </>
  );
}
