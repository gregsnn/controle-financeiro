import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatBRL } from '../../../shared/lib/format/currency';
import { formatMonthName } from '../../../shared/lib/format/intl';
import type { MonthMargin } from '../../../shared/selectors/monthMargin';
import type { CrudEntity } from '../../../shared/state/financeStore';
import { useFinanceStore } from '../../../shared/state/hooks';
import { selectViewMonthMargin } from '../../../shared/state/selectors';
import { Icon } from '../../../shared/ui/icons/Icon';
import { ModalShell } from '../../../shared/ui/modals';
import { executeCaptureDraft } from '../engine/executor';
import { recordCaptureMetric } from '../engine/metrics';
import { parseReceiptCaptureSource, readReceiptFile } from '../engine/ocr/receiptParser';
import { parseCaptureInput } from '../engine/parser';
import { loadCapturePreferences, rememberCaptureDraft } from '../engine/preferences';
import { buildCapturePreview } from '../engine/previewBuilder';
import type { CaptureDraft } from '../engine/types';
import { useCaptureWiring } from '../hooks/useCaptureWiring';
import { t } from '../i18n';
import { CaptureImpact } from './CaptureImpact';
import { CaptureReviewModal } from './CaptureReviewModal';
import {
  buildParsedRows,
  installmentInfo,
  savedText,
  withCleanDescription,
  withDefaultDate,
} from './captureView';
import './CaptureSheet.css';

interface CaptureSheetProps {
  open: boolean;
  onClose: () => void;
  /** Muda a cada toque na câmera da barra: abre o seletor de foto do cupom. */
  photoRequest?: number;
}

const ENTITIES: CrudEntity[] = ['variableExpenses', 'fixedExpenses', 'installments', 'revenues'];

interface Snapshot {
  margin: MonthMargin;
  ids: Record<CrudEntity, Set<string>>;
}

interface ImpactState {
  before: MonthMargin;
  after: MonthMargin;
  saved: string;
  note?: string;
  created: Array<{ entity: CrudEntity; id: string }>;
  text: string;
}

const RECEIPT_ACCEPT = 'image/*,.txt,text/plain,.xml,application/xml,text/xml,.pdf,application/pdf';

/**
 * Sheet "Anotar gasto": frase livre, campos entendidos (os duvidosos em amarelo),
 * salvar e, em seguida, o impacto no mês com Desfazer.
 */
export function CaptureSheet({ open, onClose, photoRequest = 0 }: CaptureSheetProps) {
  const store = useFinanceStore();
  const { captureContext, executorActions } = useCaptureWiring();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reviewSnapshot = useRef<Snapshot | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<CaptureDraft | null>(null);
  const [impact, setImpact] = useState<ImpactState | null>(null);
  const [repeatText, setRepeatText] = useState(
    () => loadCapturePreferences().lastVariableExpenseText
  );

  const draft = useMemo(
    () =>
      text.trim()
        ? withDefaultDate(
            withCleanDescription(parseCaptureInput(text, captureContext).draft),
            captureContext
          )
        : null,
    [captureContext, text]
  );
  const preview = draft ? buildCapturePreview(draft) : null;
  const rows = draft ? buildParsedRows(draft, captureContext) : [];
  const canSave = Boolean(preview?.canExecute && draft && draft.warnings.length === 0);

  useEffect(() => {
    if (photoRequest > 0) fileRef.current?.click();
  }, [photoRequest]);

  const focusInput = () => window.setTimeout(() => inputRef.current?.focus(), 0);

  const snapshot = (): Snapshot => {
    const state = store.getState();
    return {
      margin: selectViewMonthMargin(state),
      ids: Object.fromEntries(
        ENTITIES.map((entity) => [entity, new Set(state.data[entity].map((item) => item.id))])
      ) as Snapshot['ids'],
    };
  };

  const noteFor = (saved: CaptureDraft) => {
    const monthKey = captureContext.currentMonthKey;
    if (saved.intent === 'installment') {
      const parts = installmentInfo(saved, captureContext);
      return parts.startMonth === monthKey
        ? t('impact.noteInstallment', {
            amount: formatBRL(parts.value),
            month: formatMonthName(monthKey),
          })
        : t('impact.noteLater', { month: formatMonthName(parts.startMonth) });
    }
    const date = saved.fields.date ? String(saved.fields.date) : '';
    if (saved.intent === 'variableExpense' && date && date.slice(0, 7) !== monthKey) {
      return t('impact.noteLater', { month: formatMonthName(date.slice(0, 7)) });
    }
    return undefined;
  };

  const showImpact = (saved: CaptureDraft, before: Snapshot) => {
    const state = store.getState();
    const created = ENTITIES.flatMap((entity) =>
      state.data[entity]
        .filter((item) => !before.ids[entity].has(item.id) && !item.deletedAt)
        .map((item) => ({ entity, id: item.id }))
    );
    setRepeatText(loadCapturePreferences().lastVariableExpenseText);
    setImpact({
      before: before.margin,
      after: selectViewMonthMargin(state),
      saved: savedText(saved, captureContext, buildCapturePreview(saved).summary),
      note: noteFor(saved),
      created,
      text: saved.rawText,
    });
    setText('');
    setError(null);
    setInfo(null);
  };

  const openReview = (target: CaptureDraft) => {
    recordCaptureMetric('reviewed', target.intent);
    reviewSnapshot.current = snapshot();
    setReviewDraft(target);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setInfo(null);
    if (!draft.fields.amount && draft.intent !== 'markAsPaid') {
      setError(t('error.noAmount'));
      return;
    }
    if (!canSave) {
      openReview(draft);
      return;
    }
    const before = snapshot();
    try {
      const result = await executeCaptureDraft(
        draft,
        { currentMonthKey: captureContext.currentMonthKey, cards: captureContext.cards },
        executorActions
      );
      if (!result.executed) {
        openReview(draft);
        return;
      }
    } catch (failure) {
      console.error('Erro ao salvar captura:', failure);
      setError(t('error.saveFailed'));
      return;
    }
    rememberCaptureDraft(draft);
    recordCaptureMetric('saved', draft.intent);
    showImpact(draft, before);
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
    setText(impact.text);
    setImpact(null);
    setInfo(t('sheet.undone'));
    focusInput();
  };

  return (
    <>
      <ModalShell
        open={open && !reviewDraft}
        title={impact ? t('impact.title') : t('sheet.title')}
        hideTitle={Boolean(impact)}
        onClose={close}
      >
        {impact ? (
          <CaptureImpact
            before={impact.before}
            after={impact.after}
            monthKey={captureContext.currentMonthKey}
            saved={impact.saved}
            note={impact.note}
            canUndo={impact.created.length > 0}
            onUndo={undo}
            onAnother={another}
          />
        ) : (
          <form className="capture-sheet" onSubmit={submit} noValidate>
            <div className="capture-input">
              <label className="sr-only" htmlFor={inputId}>
                {t('sheet.inputLabel')}
              </label>
              <input
                id={inputId}
                ref={inputRef}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setError(null);
                  setInfo(null);
                }}
                placeholder={t('sheet.placeholder')}
                autoComplete="off"
                enterKeyHint="done"
                aria-describedby={error ? `${inputId}-error` : undefined}
                aria-invalid={error ? true : undefined}
              />
              <button
                type="button"
                className="iconbtn capture-cam"
                aria-label={t('sheet.photo')}
                onClick={() => fileRef.current?.click()}
              >
                <Icon name="cam" />
              </button>
              <input
                ref={fileRef}
                className="sr-only"
                type="file"
                tabIndex={-1}
                aria-hidden="true"
                accept={RECEIPT_ACCEPT}
                onChange={(event) => {
                  const [file] = Array.from(event.target.files || []);
                  if (file) void readReceipt(file);
                }}
              />
            </div>

            {error ? (
              <p className="capture-msg warn" id={`${inputId}-error`} role="alert">
                <Icon name="warn" />
                {error}
              </p>
            ) : null}
            {reading ? (
              <p className="capture-msg" role="status">
                {t('sheet.reading')}
              </p>
            ) : null}
            {info ? (
              <p className="capture-msg" role="status">
                <Icon name="undo" />
                {info}
              </p>
            ) : null}

            {draft && rows.length > 0 ? (
              <>
                <p className="capture-hint">{t('sheet.hint')}</p>
                <div className="parsed" role="group" aria-label={t('sheet.parsedLabel')}>
                  {rows.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      className={row.doubt ? 'doubt' : undefined}
                      onClick={() => openReview(draft)}
                    >
                      <span className="k">{row.label}</span>
                      <span className="v">
                        {row.value}
                        {row.reason ? <small>{row.reason}</small> : null}
                      </span>
                      {row.doubt ? (
                        <span className="flag">
                          <Icon name="warn" />
                          {t('field.check')}
                        </span>
                      ) : (
                        <span className="chev" aria-hidden="true">
                          <Icon name="chev" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="capture-hint">{t('sheet.empty')}</p>
            )}

            {!text.trim() && repeatText ? (
              <button
                type="button"
                className="btn btn-text capture-repeat"
                onClick={() => {
                  setText(repeatText);
                  focusInput();
                }}
              >
                <Icon name="undo" />
                {t('sheet.repeat', { text: repeatText })}
              </button>
            ) : null}

            <div className="capture-acts">
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={!text.trim() || reading}
              >
                {draft && !canSave && draft.fields.amount ? t('sheet.review') : t('sheet.save')}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      <CaptureReviewModal
        draft={reviewDraft}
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
