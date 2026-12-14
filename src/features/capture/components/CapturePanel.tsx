import { useMemo, useState } from 'react';
import { ALLOWED_PAYMENT_METHODS, OVERRIDE_TYPES } from '../../../shared/domain/constants';
import { useI18n } from '../../../shared/lib/i18n';
import { useEntityActions, useFinanceSelector } from '../../../shared/state/hooks';
import {
  selectCards,
  selectMonthFixedExpenses,
  selectMonthInstallments,
  selectMonthRevenues,
  selectViewMonth,
} from '../../../shared/state/selectors';
import { useMonthOverridesActions } from '../../../shared/state/useMonthOverridesActions';
import { CATEGORIES } from '../../../shared/ui/constants';
import type { CaptureDraft } from '../engine/types';
import { CaptureReviewModal } from './CaptureReviewModal';
import { QuickCaptureBar } from './QuickCaptureBar';

export type CaptureDestination = 'gastos' | 'parcelas' | 'receitas';

const DESTINATION_LABELS: Record<CaptureDestination, string> = {
  gastos: 'Despesas',
  parcelas: 'Cartões',
  receitas: 'Receitas',
};

export function captureDestination(draft: CaptureDraft): CaptureDestination {
  if (draft.intent === 'revenue') return 'receitas';
  if (['installment', 'cardBill', 'markAsPaid'].includes(draft.intent)) return 'parcelas';
  return 'gastos';
}

interface CapturePanelProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  activeTab: string;
  onNavigate: (tab: CaptureDestination) => void;
}

/** Captura rápida ligada ao store: barra, revisão e atalho para a aba de destino. */
export function CapturePanel({
  isOpen,
  onOpen,
  onClose,
  activeTab,
  onNavigate,
}: CapturePanelProps) {
  const { normalizeCardName } = useI18n();
  const currentMonthKey = useFinanceSelector(selectViewMonth);
  const cards = useFinanceSelector(selectCards);
  const fixedExpenses = useFinanceSelector(selectMonthFixedExpenses);
  const installments = useFinanceSelector(selectMonthInstallments);
  const revenues = useFinanceSelector(selectMonthRevenues);
  const variable = useEntityActions('variableExpenses');
  const fixed = useEntityActions('fixedExpenses');
  const installment = useEntityActions('installments');
  const revenue = useEntityActions('revenues');
  const { setMonthCardBill, setMonthRevenueReceived, toggleMonthPaid } = useMonthOverridesActions();
  const [reviewDraft, setReviewDraft] = useState<CaptureDraft | null>(null);
  const [lastSaved, setLastSaved] = useState<CaptureDraft | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const captureContext = useMemo(
    () => ({
      currentMonthKey,
      cards,
      categories: CATEGORIES,
      paymentMethods: [...ALLOWED_PAYMENT_METHODS],
      paymentTargets: [
        ...cards.map((card) => ({
          id: card.id,
          label: normalizeCardName(card.name),
          type: 'cardBill' as const,
        })),
        ...fixedExpenses.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'fixedExpense' as const,
        })),
        ...installments.map((item) => ({
          id: item.id,
          label: item.name,
          type: 'installment' as const,
        })),
        ...revenues.map((item) => ({ id: item.id, label: item.name, type: 'revenue' as const })),
      ],
    }),
    [currentMonthKey, cards, fixedExpenses, installments, revenues, normalizeCardName]
  );

  const executorActions = useMemo(
    () => ({
      addVariableExpense: variable.add,
      addFixedExpense: fixed.add,
      addInstallment: installment.add,
      addRevenue: revenue.add,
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
      variable,
      fixed,
      installment,
      revenue,
      setMonthCardBill,
      setMonthRevenueReceived,
      toggleMonthPaid,
    ]
  );

  const destination = lastSaved ? captureDestination(lastSaved) : null;
  const afterSave = (draft: CaptureDraft) => {
    setReviewDraft(null);
    setLastSaved(draft);
    setResetSignal((value) => value + 1);
  };

  return (
    <>
      {isOpen ? (
        <QuickCaptureBar
          captureContext={captureContext}
          executorActions={executorActions}
          onReview={setReviewDraft}
          onSaved={setLastSaved}
          resetSignal={resetSignal}
          onClose={onClose}
          autoFocus
        />
      ) : null}
      <CaptureReviewModal
        draft={reviewDraft}
        captureContext={captureContext}
        executorActions={executorActions}
        onClose={() => setReviewDraft(null)}
        onSaved={afterSave}
        onSavedAndAddAnother={(draft) => {
          afterSave(draft);
          onOpen();
        }}
      />
      {destination && destination !== activeTab ? (
        <button
          className="quick-capture-destination-link"
          type="button"
          onClick={() => {
            onNavigate(destination);
            setLastSaved(null);
          }}
        >
          Abrir em {DESTINATION_LABELS[destination]}
        </button>
      ) : null}
    </>
  );
}
