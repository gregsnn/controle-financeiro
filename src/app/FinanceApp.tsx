import { Moon, Sun, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { type CaptureDraft, CaptureReviewModal, QuickCaptureBar } from '../features/capture';
import { CardBillsSection, useCardDeleteReasons } from '../features/cards';
import { ExpensesSection } from '../features/expenses';
import { InstallmentsSection } from '../features/installments';
import { RevenuesSection } from '../features/revenues';
import { prefetchChartModule, SummaryDashboard, useCharts } from '../features/summary';
import { AppTabs } from './components/AppTabs';
import { LoadingScreen } from './components/LoadingScreen';
import { ExportButton } from './components/ExportButton';
import { type PieMode, ALLOWED_PAYMENT_METHODS, OVERRIDE_TYPES } from '../shared/domain/constants';
import type { CardBillItem } from '../shared/domain/types';
import {
  useEntityActions,
  useFinanceActions,
  useFinanceSelector,
  useThemeSync,
} from '../shared/state/hooks';
import {
  selectCards,
  selectFixedExpenses,
  selectMonthCardBills,
  selectMonthOverrides,
  selectMonthRevenueAmounts,
  selectMonthView,
  selectStatus,
  selectTheme,
  selectViewDate,
  selectViewMonth,
} from '../shared/state/selectors';
import { useHashImport } from './hooks/useHashImport';
import { useMonthOverridesActions } from '../shared/state/useMonthOverridesActions';
import { useI18n } from '../shared/lib/i18n';
import { monthLabel } from '../shared/lib/utils';
import { CATEGORIES, TABS } from '../shared/ui/constants';

export default function FinanceApp() {
  const { t, normalizeCardName } = useI18n();
  const status = useFinanceSelector(selectStatus);
  const isReady = status === 'ready';
  const monthView = useFinanceSelector(selectMonthView);
  const currentKey = useFinanceSelector(selectViewMonth);
  const currentDate = useFinanceSelector(selectViewDate);
  const fixedExpenses = useFinanceSelector(selectFixedExpenses);
  const monthOverrides = useFinanceSelector(selectMonthOverrides);
  const monthCardBills = useFinanceSelector(selectMonthCardBills);
  const monthRevenueAmounts = useFinanceSelector(selectMonthRevenueAmounts);
  const cardBillsList = useFinanceSelector(selectCards);
  const theme = useFinanceSelector(selectTheme);
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  const actions = useFinanceActions();
  useThemeSync();
  const fixedActions = useEntityActions('fixedExpenses');
  const variableActions = useEntityActions('variableExpenses');
  const installmentActions = useEntityActions('installments');
  const revenueActions = useEntityActions('revenues');
  const [activeTab, setActiveTab] = useState('resumo');
  const [pieMode, setPieMode] = useState<PieMode>('categories');
  const [reviewDraft, setReviewDraft] = useState<CaptureDraft | null>(null);
  const [lastSavedCapture, setLastSavedCapture] = useState<CaptureDraft | null>(null);
  const [captureResetSignal, setCaptureResetSignal] = useState(0);
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState(false);
  const { pieChartRef, barChartRef } = useCharts(monthView, pieMode, activeTab);
  const {
    setMonthCardBill,
    setMonthFixedExpenseAmount,
    setMonthRevenueAmount,
    setMonthRevenueReceived,
    toggleMonthPaid,
  } = useMonthOverridesActions();

  const handleSetCardList = (nextCardList: CardBillItem[]) => {
    actions.setCardBills(nextCardList);
  };

  const cardListMapped = cardBillsList.map((cb) => ({
    key: cb.id,
    label: normalizeCardName(cb.name),
  }));
  const captureContext = useMemo(
    () => ({
      currentMonthKey: currentKey,
      cards: cardBillsList,
      categories: CATEGORIES,
      paymentMethods: [...ALLOWED_PAYMENT_METHODS],
      paymentTargets: [
        ...cardBillsList.map((card) => ({
          id: card.id,
          label: normalizeCardName(card.name),
          type: 'cardBill' as const,
        })),
        ...monthView.fixedExpenses.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'fixedExpense' as const,
        })),
        ...monthView.installments.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'installment' as const,
        })),
        ...monthView.revenues.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'revenue' as const,
        })),
      ],
    }),
    [
      currentKey,
      monthView.fixedExpenses,
      monthView.installments,
      monthView.revenues,
      normalizeCardName,
      cardBillsList,
    ]
  );
  const captureExecutorActions = useMemo(
    () => ({
      addVariableExpense: variableActions.add,
      addFixedExpense: fixedActions.add,
      addInstallment: installmentActions.add,
      addRevenue: revenueActions.add,
      setMonthCardBill,
      setCardBillPaid: (cardId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.CARD_BILL_PAYMENT, cardId, paid),
      setFixedExpensePaid: (itemId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, itemId, paid),
      setInstallmentPaid: (itemId: string, paid: boolean) =>
        toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, itemId, paid),
      setRevenueReceived: setMonthRevenueReceived,
    }),
    [
      fixedActions.add,
      installmentActions.add,
      revenueActions.add,
      variableActions.add,
      setMonthCardBill,
      setMonthRevenueReceived,
      toggleMonthPaid,
    ]
  );

  const cardDeleteReasons = useCardDeleteReasons({
    cardBills: cardBillsList,
    fixedExpenses,
    monthViewVariableExpenses: monthView.variableExpenses,
    monthViewInstallments: monthView.installments,
    monthCardBills,
    currentKey,
  });

  const captureDestinationTab = (draft: CaptureDraft) => {
    if (draft.intent === 'revenue') return 'receitas';
    if (['installment', 'cardBill', 'markAsPaid'].includes(draft.intent)) return 'parcelas';
    return 'gastos';
  };

  const captureDestinationLabel = (draft: CaptureDraft) => {
    if (draft.intent === 'revenue') return 'Receitas';
    if (['installment', 'cardBill', 'markAsPaid'].includes(draft.intent)) return 'Cartões';
    return 'Despesas';
  };
  const shouldShowCaptureDestination =
    lastSavedCapture !== null && captureDestinationTab(lastSavedCapture) !== activeTab;

  useEffect(() => {
    prefetchChartModule();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsQuickCaptureOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useHashImport({ isReady, onImport: actions.importBackup });

  const renderTabContent = (tabId: string) => {
    if (tabId === 'resumo') {
      return (
        <SummaryDashboard
          monthView={monthView}
          monthCardBills={monthCardBills}
          monthOverrides={monthOverrides}
          currentMonthKey={currentKey}
          pieMode={pieMode}
          setPieMode={setPieMode}
          pieChartRef={pieChartRef}
          barChartRef={barChartRef}
          onToggleMonthPaid={toggleMonthPaid}
          cardList={cardListMapped}
          onOpenCards={() => setActiveTab('parcelas')}
        />
      );
    }

    if (tabId === 'gastos') {
      return (
        <ExpensesSection
          items={fixedExpenses}
          variableItems={monthView.variableExpenses}
          currentMonthKey={currentKey}
          monthOverrides={monthOverrides}
          cardList={cardBillsList}
          onAdd={fixedActions.add}
          onEdit={fixedActions.update}
          onDelete={fixedActions.remove}
          onAddVariable={variableActions.add}
          onEditVariable={variableActions.update}
          onDeleteVariable={variableActions.remove}
          onToggleVariablePaid={(id, paid) => variableActions.update(id, { paid })}
          onMonthFixedExpenseAmount={setMonthFixedExpenseAmount}
          onTogglePaid={(itemId, paid) =>
            toggleMonthPaid(OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT, itemId, paid)
          }
        />
      );
    }

    if (tabId === 'parcelas') {
      return (
        <section className="cards-section">
          <CardBillsSection
            cardBills={monthCardBills}
            onSetCardBill={setMonthCardBill}
            cardList={cardBillsList}
            onSetCardList={handleSetCardList}
            cardDeleteReasons={cardDeleteReasons}
          />

          <InstallmentsSection
            items={monthView.installments}
            currentMonthKey={currentKey}
            monthOverrides={monthOverrides}
            cardList={cardBillsList}
            onAdd={installmentActions.add}
            onEdit={installmentActions.update}
            onDelete={installmentActions.remove}
            onTogglePaid={(itemId, paid) =>
              toggleMonthPaid(OVERRIDE_TYPES.INSTALLMENT_PAYMENT, itemId, paid)
            }
          />
        </section>
      );
    }

    return (
      <RevenuesSection
        items={monthView.revenues}
        currentMonthKey={currentKey}
        monthRevenueAmounts={monthRevenueAmounts}
        onAdd={revenueActions.add}
        onEdit={revenueActions.update}
        onDelete={revenueActions.remove}
        onMonthRevenueAmount={setMonthRevenueAmount}
        onToggleReceived={setMonthRevenueReceived}
      />
    );
  };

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

  if (!isReady) {
    return (
      <div className="app">
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="app">
      <h2 className="sr-only">Painel de controle financeiro</h2>

      <header className="app-topbar">
        <div className="app-brand" aria-label="Controle Financeiro">
          <span className="app-brand-mark" aria-hidden="true"></span>
          <span>Controle Financeiro</span>
        </div>

        <div className="app-month-stepper" role="group" aria-label="Navegação de meses">
          <button
            className="month-step-btn month-step-btn--icon"
            type="button"
            onClick={() => actions.changeMonth(-1)}
            aria-label="Mês anterior"
          >
            &lt;
          </button>
          <h2>{monthLabel(currentDate)}</h2>
          <button
            className="month-step-btn month-step-btn--icon"
            type="button"
            onClick={() => actions.changeMonth(1)}
            aria-label="Próximo mês"
          >
            &gt;
          </button>
        </div>

        <div className="app-topbar-actions">
          <button
            className={`capture-toggle-btn ${isQuickCaptureOpen ? 'active' : ''}`}
            type="button"
            aria-expanded={isQuickCaptureOpen}
            aria-controls="quick-capture-panel"
            title="Abrir captura rápida (Ctrl/Cmd+K)"
            aria-label="Captura rápida"
            onClick={() => setIsQuickCaptureOpen((value) => !value)}
          >
            <Zap size={14} strokeWidth={2.3} aria-hidden />
            <span className="btn-label">Captura</span>
          </button>
          <ExportButton />
          <button
            className="theme-btn"
            onClick={() => actions.setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Mudar para tema ${theme === 'dark' ? 'Claro' : 'Escuro'}`}
            title={`Mudar para tema ${theme === 'dark' ? 'Claro' : 'Escuro'}`}
          >
            <ThemeIcon aria-hidden="true" className="theme-btn-icon" size={15} strokeWidth={2} />
          </button>
        </div>
      </header>

      <div className="dashboard-shell">
        {isQuickCaptureOpen ? (
          <QuickCaptureBar
            captureContext={captureContext}
            executorActions={captureExecutorActions}
            onReview={setReviewDraft}
            onSaved={setLastSavedCapture}
            resetSignal={captureResetSignal}
            onClose={() => setIsQuickCaptureOpen(false)}
            autoFocus
          />
        ) : null}
        <CaptureReviewModal
          draft={reviewDraft}
          captureContext={captureContext}
          executorActions={captureExecutorActions}
          onClose={() => setReviewDraft(null)}
          onSaved={(draft) => {
            setReviewDraft(null);
            setLastSavedCapture(draft);
            setCaptureResetSignal((value) => value + 1);
          }}
          onSavedAndAddAnother={(draft) => {
            setReviewDraft(null);
            setLastSavedCapture(draft);
            setIsQuickCaptureOpen(true);
            setCaptureResetSignal((value) => value + 1);
          }}
        />
        {shouldShowCaptureDestination ? (
          <button
            className="quick-capture-destination-link"
            type="button"
            onClick={() => {
              setActiveTab(captureDestinationTab(lastSavedCapture));
              setLastSavedCapture(null);
            }}
          >
            Abrir em {captureDestinationLabel(lastSavedCapture)}
          </button>
        ) : null}

        <section className="dashboard-controls">
          <AppTabs tabs={TABS} activeTab={activeTab} translate={t} onChange={setActiveTab} />
        </section>

        <main className="app-content" aria-live="polite">
          <div className="app-screen app-screen--active" key={activeTab}>
            {renderTabContent(activeTab)}
          </div>
        </main>
      </div>
    </div>
  );
}
