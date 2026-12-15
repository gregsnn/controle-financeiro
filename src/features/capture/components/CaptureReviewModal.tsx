import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  defaultPaymentMethod,
  executeCaptureDraft,
  type CaptureExecutorActions,
} from '../engine/executor';
import { daysInMonth } from '../../../shared/lib/dates';
import { recordCaptureMetric } from '../engine/metrics';
import { rememberCaptureDraft } from '../engine/preferences';
import type { CaptureContext, CaptureDraft, CaptureFields, CaptureIntent } from '../engine/types';
import { buildCapturePreview } from '../engine/previewBuilder';
import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '../../../shared/domain/constants';
import { sentenceCase } from '../../../shared/lib/format/labels';
import { ModalShell } from '../../../shared/ui/modals';
import { t, type CaptureMessageKey } from '../i18n';

interface CaptureReviewModalProps {
  draft: CaptureDraft | null;
  captureContext: CaptureContext;
  executorActions: CaptureExecutorActions;
  onClose: () => void;
  onSaved: (draft: CaptureDraft) => void;
  onSavedAndAddAnother: (draft: CaptureDraft) => void;
}

const INTENT_OPTIONS: CaptureIntent[] = [
  'variableExpense',
  'fixedExpense',
  'installment',
  'revenue',
  'cardBill',
  'markAsPaid',
];

const missingLabel = (field: string) => t(`missing.${field}` as CaptureMessageKey);

function saveError(reason?: string) {
  if (reason === 'unknown-intent') return t('review.unknownIntent');
  if (reason?.startsWith('missing:')) {
    return t('review.missing', { fields: reason.slice(8).split(',').map(missingLabel).join(', ') });
  }
  return t('review.saveFailed');
}

function requiredFields(intent: CaptureIntent, fields: CaptureFields) {
  const missing: string[] = [];

  if (intent === 'unknown') missing.push('intent');
  if (!['markAsPaid', 'unknown'].includes(intent) && !fields.amount) missing.push('amount');
  if (!['cardBill', 'markAsPaid', 'unknown'].includes(intent) && !fields.description) {
    missing.push('description');
  }
  if (['installment', 'cardBill'].includes(intent) && !fields.card) {
    missing.push('card');
  }
  if (intent === 'variableExpense' && fields.paymentMethod === 'cartao' && !fields.card) {
    missing.push('card');
  }
  if (intent === 'markAsPaid' && !fields.card && !fields.paymentTarget) missing.push('target');
  if (intent === 'fixedExpense' && !fields.day) missing.push('day');
  if (['variableExpense', 'installment'].includes(intent) && fields.dateInvalid) {
    missing.push('day');
  }
  if (intent === 'installment' && !fields.totalInstallments) missing.push('totalInstallments');

  return missing;
}

function normalizeFields(fields: CaptureFields): CaptureFields {
  return {
    ...fields,
    amount: fields.amount ? Number(fields.amount) : undefined,
    day: fields.day ? Number(fields.day) : undefined,
    totalInstallments: fields.totalInstallments ? Number(fields.totalInstallments) : undefined,
    recurring: fields.recurring === true || fields.recurring === 'true',
  };
}

export function CaptureReviewModal({
  draft,
  captureContext,
  executorActions,
  onClose,
  onSaved,
  onSavedAndAddAnother,
}: CaptureReviewModalProps) {
  const [intent, setIntent] = useState<CaptureIntent>('unknown');
  const [fields, setFields] = useState<CaptureFields>({});
  const [error, setError] = useState('');
  const [attempted, setAttempted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (!draft) return;
    setIntent(
      draft.intent === 'unknown' ? draft.alternatives[0] || 'variableExpense' : draft.intent
    );
    setFields(draft.fields);
    setError('');
    setAttempted(false);
  }, [draft]);

  const editedDraft = useMemo<CaptureDraft | null>(() => {
    if (!draft) return null;
    const normalizedFields = normalizeFields(fields);
    const missingFields = requiredFields(intent, normalizedFields);
    return {
      ...draft,
      intent,
      fields: normalizedFields,
      missingFields,
      warnings: missingFields.length ? [t('review.missingWarning')] : [],
    };
  }, [draft, fields, intent]);
  const preview = editedDraft ? buildCapturePreview(editedDraft) : null;
  const missing = editedDraft?.missingFields ?? [];
  const missingMessage = missing.length
    ? t('review.missing', { fields: missing.map(missingLabel).join(', ') })
    : '';
  const required = new Set(requiredFields(intent, {}));
  const showMissing = attempted && missing.length > 0;

  /** Atributos de validação do campo: obrigatório, inválido (após tentar salvar) e a mensagem. */
  const fieldProps = (key: string) => ({
    'data-field': key,
    'aria-required': required.has(key) || undefined,
    'aria-invalid': showMissing && missing.includes(key) ? true : undefined,
    'aria-describedby': showMissing && missing.includes(key) ? errorId : undefined,
  });
  const label = (text: string, key: string) => (
    <span>
      {text}
      {required.has(key) ? <span className="req"> {t('review.required')}</span> : null}
    </span>
  );

  const updateField = (key: string, value: string | boolean) => {
    setFields((prev) => {
      const next: CaptureFields = { ...prev, [key]: value };
      // O dia da conferência manda na data gravada (mesmo mês da data entendida).
      if (key === 'day') {
        const day = Number(value);
        const month = String(prev.date || `${captureContext.currentMonthKey}-01`).slice(0, 7);
        if (Number.isInteger(day) && day >= 1) {
          next.date = `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
          next.dateInvalid = false;
        }
      }
      return next;
    });
  };

  const updatePaymentTarget = (value: string) => {
    const target = captureContext.paymentTargets?.find(
      (item) => `${item.type}:${item.id}` === value
    );
    setFields((prev) => ({
      ...prev,
      paymentTarget: target?.id || '',
      paymentTargetType: target?.type || '',
    }));
  };

  const closeAsCancelled = useCallback(() => {
    if (editedDraft) recordCaptureMetric('cancelled', editedDraft.intent);
    onClose();
  }, [editedDraft, onClose]);

  const save = async (afterSave: (draft: CaptureDraft) => void) => {
    if (!editedDraft) return;

    if (editedDraft.missingFields.length > 0) {
      setAttempted(true);
      setError('');
      const first = editedDraft.missingFields
        .map((key) => formRef.current?.querySelector<HTMLElement>(`[data-field="${key}"]`))
        .find(Boolean);
      first?.focus();
      return;
    }

    let result;
    try {
      result = await executeCaptureDraft(
        editedDraft,
        { currentMonthKey: captureContext.currentMonthKey, cards: captureContext.cards },
        executorActions
      );
    } catch (failure) {
      console.error('Erro ao salvar captura:', failure);
      setError(t('review.saveFailed'));
      return;
    }

    if (!result.executed) {
      setError(saveError(result.reason));
      return;
    }

    rememberCaptureDraft(editedDraft);
    recordCaptureMetric('saved', editedDraft.intent);
    afterSave(editedDraft);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await save(onSaved);
  };

  return (
    <ModalShell open={Boolean(draft)} title={t('review.title')} onClose={closeAsCancelled}>
      <form className="modal-form capture-review-form" onSubmit={submit} ref={formRef} noValidate>
        {preview ? (
          <div className="capture-review-preview">
            <strong>{preview.title}</strong>
            <span>{preview.summary}</span>
          </div>
        ) : null}

        <div className="form-grid">
          <label className="field">
            <span>{t('review.type')}</span>
            <select
              value={intent}
              onChange={(event) => setIntent(event.target.value as CaptureIntent)}
            >
              {INTENT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {t(`intent.${option}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {label(t('review.description'), 'description')}
            <input
              {...fieldProps('description')}
              value={String(fields.description || '')}
              onChange={(event) => updateField('description', event.target.value)}
            />
          </label>
        </div>

        <div className="form-grid tri">
          <label className="field">
            {label(t('review.amount'), 'amount')}
            <input
              {...fieldProps('amount')}
              type="number"
              min="0"
              step="0.01"
              value={String(fields.amount || '')}
              onChange={(event) => updateField('amount', event.target.value)}
            />
          </label>
          <label className="field">
            {label(t('review.day'), 'day')}
            <input
              {...fieldProps('day')}
              type="number"
              min="1"
              max="31"
              value={String(fields.day || '')}
              onChange={(event) => updateField('day', event.target.value)}
            />
          </label>
          <label className="field">
            {label(t('review.installments'), 'totalInstallments')}
            <input
              {...fieldProps('totalInstallments')}
              type="number"
              min="1"
              value={String(fields.totalInstallments || '')}
              onChange={(event) => updateField('totalInstallments', event.target.value)}
            />
          </label>
        </div>

        <div className="form-grid tri">
          <label className="field">
            <span>{t('review.category')}</span>
            <select
              value={String(fields.category || 'outro')}
              onChange={(event) => updateField('category', event.target.value)}
            >
              {Object.entries(captureContext.categories).map(([value, label]) => (
                <option key={value} value={value}>
                  {sentenceCase(label)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('review.payment')}</span>
            <select
              value={String(fields.paymentMethod || defaultPaymentMethod(intent, fields))}
              onChange={(event) => updateField('paymentMethod', event.target.value)}
            >
              {captureContext.paymentMethods.map((method) => (
                <option key={method} value={method}>
                  {isPaymentMethod(method) ? PAYMENT_METHOD_LABELS[method] : method}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {label(t('review.card'), 'card')}
            <select
              {...fieldProps('card')}
              value={String(fields.card || '')}
              onChange={(event) => updateField('card', event.target.value)}
            >
              <option value="">{t('review.select')}</option>
              {captureContext.cards.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {label(t('review.target'), 'target')}
            <select
              {...fieldProps('target')}
              value={
                fields.paymentTarget && fields.paymentTargetType
                  ? `${fields.paymentTargetType}:${fields.paymentTarget}`
                  : ''
              }
              onChange={(event) => updatePaymentTarget(event.target.value)}
            >
              <option value="">{t('review.select')}</option>
              {(captureContext.paymentTargets || []).map((target) => (
                <option key={`${target.type}:${target.id}`} value={`${target.type}:${target.id}`}>
                  {target.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field capture-review-checkbox">
          <input
            type="checkbox"
            checked={fields.recurring === true}
            onChange={(event) => updateField('recurring', event.target.checked)}
          />
          <span>{t('review.recurring')}</span>
        </label>

        {showMissing ? (
          <p className="capture-review-error" id={errorId} role="alert">
            {missingMessage}
          </p>
        ) : null}
        {error ? (
          <p className="capture-review-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="factions">
          <button className="btn-save" type="submit">
            {t('review.save')}
          </button>
          <button
            className="btn-secondary"
            type="button"
            onClick={() => void save(onSavedAndAddAnother)}
          >
            {t('review.saveAnother')}
          </button>
          <button className="btn-cancel" type="button" onClick={closeAsCancelled}>
            {t('review.cancel')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
