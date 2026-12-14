import { useEffect, useState } from 'react';
import { CapturePanel } from '../features/capture';
import { CardsTab } from '../features/cards';
import { ExpensesTab } from '../features/expenses';
import { InstallmentsTab } from '../features/installments';
import { RevenuesTab } from '../features/revenues';
import { prefetchChartModule, SummaryTab } from '../features/summary';
import type { PieMode } from '../shared/domain/constants';
import { useI18n } from '../shared/lib/i18n';
import { useFinanceActions, useFinanceSelector, useThemeSync } from '../shared/state/hooks';
import { selectStatus } from '../shared/state/selectors';
import { TABS } from '../shared/ui/constants';
import { AppHeader } from './components/AppHeader';
import { AppTabs } from './components/AppTabs';
import { LoadingScreen } from './components/LoadingScreen';
import { useHashImport } from './hooks/useHashImport';

/**
 * Shell do app: carga, cabeçalho e navegação. Cada aba assina só as fatias do store
 * que usa; a aba ativa é a única montada.
 */
export default function App() {
  const { t } = useI18n();
  const status = useFinanceSelector(selectStatus);
  const { importBackup } = useFinanceActions();
  const [activeTab, setActiveTab] = useState('resumo');
  const [pieMode, setPieMode] = useState<PieMode>('categories');
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  useThemeSync();
  useHashImport({ isReady: status === 'ready', onImport: importBackup });

  useEffect(() => {
    prefetchChartModule();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsCaptureOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (status === 'error') {
    return (
      <div className="app">
        <p role="alert" className="app-load-error">
          Não foi possível abrir os dados salvos neste navegador. Nada foi alterado; recarregue a
          página para tentar de novo.
        </p>
      </div>
    );
  }

  if (status !== 'ready') {
    return (
      <div className="app">
        <LoadingScreen />
      </div>
    );
  }

  const renderTabContent = () => {
    if (activeTab === 'resumo') {
      return (
        <SummaryTab
          pieMode={pieMode}
          setPieMode={setPieMode}
          onOpenCards={() => setActiveTab('parcelas')}
        />
      );
    }
    if (activeTab === 'gastos') return <ExpensesTab />;
    if (activeTab === 'parcelas') {
      return (
        <section className="cards-section">
          <CardsTab />
          <InstallmentsTab />
        </section>
      );
    }
    return <RevenuesTab />;
  };

  return (
    <div className="app">
      <h2 className="sr-only">Painel de controle financeiro</h2>

      <AppHeader
        isCaptureOpen={isCaptureOpen}
        onToggleCapture={() => setIsCaptureOpen((value) => !value)}
      />

      <div className="dashboard-shell">
        <CapturePanel
          isOpen={isCaptureOpen}
          onOpen={() => setIsCaptureOpen(true)}
          onClose={() => setIsCaptureOpen(false)}
          activeTab={activeTab}
          onNavigate={setActiveTab}
        />

        <section className="dashboard-controls">
          <AppTabs tabs={TABS} activeTab={activeTab} translate={t} onChange={setActiveTab} />
        </section>

        <main className="app-content" aria-live="polite">
          <div className="app-screen app-screen--active" key={activeTab}>
            {renderTabContent()}
          </div>
        </main>
      </div>
    </div>
  );
}
