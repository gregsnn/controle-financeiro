import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useFinanceSelector, useFinanceStore } from '../../../shared/state/hooks';
import {
  selectToday,
  selectVariableExpenses,
  selectViewMonthMargin,
} from '../../../shared/state/selectors';
import { ModalShell } from '../../../shared/ui/modals';
import { executeCaptureDraft, expensePrefill, type ExpensePrefill } from '../engine/executor';
import { recordCaptureMetric } from '../engine/metrics';
import { parseReceiptCaptureSource, readReceiptFile } from '../engine/ocr/receiptParser';
import { rememberCaptureDraft } from '../engine/preferences';
import { findExistingCommitment } from '../engine/existingMatcher';
import { buildCapturePreview } from '../engine/previewBuilder';
import type { CaptureDraft } from '../engine/types';
import { useCaptureWiring } from '../hooks/useCaptureWiring';
import { t } from '../i18n';
import { CaptureForm } from './CaptureForm';
import { CaptureImpact, impactAnnouncement } from './CaptureImpact';
import { CaptureLive, liveImpact } from './CaptureLive';
import { CaptureReviewModal } from './CaptureReviewModal';
import {
  buildImpact,
  deriveDraft,
  freshDraft,
  takeSnapshot,
  type CaptureSnapshot,
  type ImpactState,
} from './captureSession';
import {
  buildParsedRows,
  existingAmountDiffers,
  recentExpenses,
  toExistingDraft,
  type ExistingChoice,
} from './captureView';
import './CaptureSheet.css';

interface CaptureSheetProps {
  open: boolean;
  onClose: () => void;
  /** Muda a cada toque na câmera da barra: abre o seletor de foto do cupom. */
  photoRequest?: number;
  /** Cartão citado e não cadastrado: fecha o sheet e abre o cadastro com o nome (DADOS-10). */
  onAddCard?: (name: string) => void;
  /**
   * "preencher campo a campo" (TELAS-09): fecha o sheet e abre o formulário completo de
   * gasto, já com o que a frase disse e os mesmos padrões do Anotar.
   */
  onManual?: (prefill: ExpensePrefill) => void;
}

/**
 * Sheet "Anotar gasto": frase livre, campos entendidos (os duvidosos em amarelo),
 * salvar e, em seguida, o impacto no mês com Desfazer.
 */
export function CaptureSheet({
  open,
  onClose,
  photoRequest = 0,
  onAddCard,
  onManual,
}: CaptureSheetProps) {
  const store = useFinanceStore();
  const { captureContext, executorActions } = useCaptureWiring();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reviewSnapshot = useRef<CaptureSnapshot | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<CaptureDraft | null>(null);
  const [reviewField, setReviewField] = useState<string | undefined>(undefined);
  const [impact, setImpact] = useState<ImpactState | null>(null);
  const variableExpenses = useFinanceSelector(selectVariableExpenses);
  const recent = useMemo(
    () => recentExpenses(variableExpenses, captureContext.cards),
    [variableExpenses, captureContext.cards]
  );

  const [existingChoice, setExistingChoice] = useState<ExistingChoice>('mark');
  const baseDraft = useMemo(() => deriveDraft(text, captureContext), [captureContext, text]);
  // DADOS-02: receita ou fixa que já existe vira "marcar como recebida/paga" por padrão.
  const existing = useMemo(
    () => (baseDraft ? findExistingCommitment(baseDraft, captureContext) : null),
    [baseDraft, captureContext]
  );
  const draft = useMemo(
    () =>
      baseDraft && existing ? toExistingDraft(baseDraft, existing, existingChoice) : baseDraft,
    [baseDraft, existing, existingChoice]
  );
  const existingNotice =
    baseDraft && existing
      ? {
          target: existing,
          choice: existingChoice,
          typedAmount: existingAmountDiffers(baseDraft, existing)
            ? Number(baseDraft.fields.amount)
            : null,
          monthKey: captureContext.currentMonthKey,
          of: baseDraft.intent,
        }
      : null;
  const preview = draft ? buildCapturePreview(draft) : null;
  const rows = draft ? buildParsedRows(draft, captureContext) : [];
  const canSave = Boolean(preview?.canExecute && draft && draft.warnings.length === 0);
  const margin = useFinanceSelector(selectViewMonthMargin);
  const today = useFinanceSelector(selectToday);
  const live = liveImpact(draft, margin, today);

  useEffect(() => {
    if (photoRequest > 0) fileRef.current?.click();
  }, [photoRequest]);

  // Sheet aberto depois da meia-noite: "hoje" precisa ser o de agora, não o da abertura do app.
  useEffect(() => {
    if (open) store.actions.refreshToday();
  }, [open, store]);

  const focusInput = () => window.setTimeout(() => inputRef.current?.focus(), 0);

  const snapshot = () => takeSnapshot(store.getState());

  const showImpact = (saved: CaptureDraft, before: CaptureSnapshot) => {
    setImpact(buildImpact(store.getState(), saved, before, captureContext));
    setText('');
    setError(null);
    setInfo(null);
  };

  const openReview = (target: CaptureDraft, field?: string) => {
    recordCaptureMetric('reviewed', target.intent);
    reviewSnapshot.current = snapshot();
    setReviewField(field);
    setReviewDraft(target);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setInfo(null);
    if (!draft.fields.amount && draft.intent !== 'markAsPaid') {
      setError(
        t(
          draft.fields.amountNegative
            ? 'error.negativeAmount'
            : draft.fields.amountZero
              ? 'error.zeroAmount'
              : 'error.noAmount'
        )
      );
      return;
    }
    if (!canSave) {
      openReview(draft);
      return;
    }
    const { draft: fresh, context } = freshDraft(store, text, baseDraft ?? draft, captureContext);
    const freshExisting = findExistingCommitment(fresh, context);
    const toSave = freshExisting ? toExistingDraft(fresh, freshExisting, existingChoice) : fresh;
    const before = snapshot();
    try {
      const result = await executeCaptureDraft(
        toSave,
        { currentMonthKey: context.currentMonthKey, cards: context.cards },
        executorActions
      );
      if (!result.executed) {
        openReview(toSave);
        return;
      }
    } catch (failure) {
      console.error('Erro ao salvar captura:', failure);
      setError(t('error.saveFailed'));
      return;
    }
    rememberCaptureDraft(toSave);
    recordCaptureMetric('saved', toSave.intent);
    showImpact(toSave, before);
  };

  const readReceipt = async (file: File) => {
    setReading(true);
    setError(null);
    try {
      const source = await readReceiptFile(file);
      const [receiptDraft] = parseReceiptCaptureSource(source, captureContext).drafts;
      if (receiptDraft) openReview(receiptDraft);
      else setError(t('error.receipt'));
    } catch {
      setError(t('error.receipt'));
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const close = () => {
    setImpact(null);
    setError(null);
    setInfo(null);
    onClose();
  };

  const another = () => {
    setImpact(null);
    setText('');
    focusInput();
  };

  const undo = () => {
    if (!impact) return;
    impact.created.forEach(({ entity, id }) => store.actions.discard(entity, id));
    // Fatura informada ou paga: devolve o ajuste do mês como estava.
    impact.overrides.forEach(({ identity, before }) => {
      if (before) {
        store.actions.upsertMonthOverride({
          ...identity,
          amount: before.amount,
          paid: before.paid,
          name: before.name,
          hidden: before.hidden,
        });
      } else {
        store.actions.clearMonthOverride(identity);
      }
    });
    setText(impact.text);
    setExistingChoice('mark');
    setImpact(null);
    setInfo(t('sheet.undone'));
    focusInput();
  };

  return (
    <>
      <ModalShell
        open={open && !reviewDraft}
        title={impact ? impact.title : t('sheet.title')}
        hideTitle={Boolean(impact)}
        onClose={close}
        status={
          impact
            ? impactAnnouncement(
                impact.before,
                impact.after,
                impact.saved,
                captureContext.currentMonthKey
              )
            : ''
        }
      >
        {impact ? (
          <CaptureImpact
            before={impact.before}
            after={impact.after}
            monthKey={captureContext.currentMonthKey}
            saved={impact.saved}
            note={impact.note}
            canUndo={impact.created.length > 0 || impact.overrides.length > 0}
            onUndo={undo}
            onAnother={another}
          />
        ) : (
          <CaptureForm
            inputId={inputId}
            inputRef={inputRef}
            fileRef={fileRef}
            text={text}
            error={error}
            info={info}
            reading={reading}
            draft={draft}
            rows={rows}
            cards={captureContext.cards}
            canSave={canSave}
            recent={recent}
            unknownCard={draft?.fields.unknownCard ? String(draft.fields.unknownCard) : null}
            onAddCard={
              onAddCard
                ? (name) => {
                    close();
                    onAddCard(name);
                  }
                : undefined
            }
            live={live ? <CaptureLive before={live.before} after={live.after} /> : null}
            existing={existingNotice}
            onExistingChoice={setExistingChoice}
            onTextChange={(value) => {
              setText(value);
              setExistingChoice('mark');
              setError(null);
              setInfo(null);
            }}
            onRepeat={(value) => {
              setText(value);
              focusInput();
            }}
            onReview={openReview}
            onFile={(file) => void readReceipt(file)}
            onSubmit={submit}
            onManual={
              onManual
                ? () => {
                    const prefill = expensePrefill(
                      draft?.intent === 'variableExpense' ? draft : null,
                      captureContext.today ?? today
                    );
                    close();
                    onManual(prefill);
                  }
                : undefined
            }
          />
        )}
      </ModalShell>

      <CaptureReviewModal
        draft={reviewDraft}
        focusField={reviewField}
        onAddCard={
          onAddCard
            ? (name) => {
                setReviewDraft(null);
                close();
                onAddCard(name);
              }
            : undefined
        }
        captureContext={captureContext}
        executorActions={executorActions}
        onClose={() => {
          setReviewDraft(null);
          focusInput();
        }}
        onSaved={(saved) => {
          setReviewDraft(null);
          showImpact(saved, reviewSnapshot.current ?? snapshot());
        }}
        onSavedAndAddAnother={() => {
          setReviewDraft(null);
          setImpact(null);
          setText('');
          focusInput();
        }}
      />
    </>
  );
}
