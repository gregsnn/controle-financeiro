import { useCallback, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  defaultPaymentMethod,
  executeCaptureDraft,
  type CaptureExecutorActions,
} from '../engine/executor';
import { daysInMonth } from '../../../shared/lib/dates';
import { formatBRL } from '../../../shared/lib/format/currency';
import { recordCaptureMetric } from '../engine/metrics';
import { rememberCaptureDraft } from '../engine/preferences';
import type { CaptureContext, CaptureDraft, CaptureFields, CaptureIntent } from '../engine/types';
import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '../../../shared/domain/constants';
import { capitalizeFirst, sentenceCase } from '../../../shared/lib/format/labels';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { VARIABLE_CATEGORIES } from '../../../shared/ui/constants';
import { ModalShell } from '../../../shared/ui/modals';
import { t, type CaptureMessageKey } from '../i18n';
import { invalidDateText } from './captureView';

interface CaptureReviewModalProps {
  draft: CaptureDraft | null;
  captureContext: CaptureContext;
  executorActions: CaptureExecutorActions;
  onClose: () => void;
  onSaved: (draft: CaptureDraft) => void;
  onSavedAndAddAnother: (draft: CaptureDraft) => void;
  /** Campo que recebe o foco ao abrir (o chip tocado no sheet). */
  focusField?: string;
  /** Cartão citado e não cadastrado: abre o cadastro com o nome (DADOS-10). */
  onAddCard?: (name: string) => void;
}

/** Campos que cada tipo usa (USO-14): um gasto no Pix não mostra parcelas nem "o que foi pago". */
const FIELDS_BY_INTENT: Record<CaptureIntent, readonly string[]> = {
  variableExpense: ['description', 'amount', 'day', 'category', 'paymentMethod', 'card'],
  fixedExpense: ['description', 'amount', 'day', 'category', 'paymentMethod', 'card'],
  installment: ['description', 'amount', 'totalInstallments', 'day', 'category', 'card'],
  revenue: ['description', 'amount', 'day', 'recurring'],
  cardBill: ['amount', 'card'],
  markAsPaid: ['target'],
  unknown: ['description', 'amount'],
};

/** Chip do sheet → campo da conferência que recebe o foco. */
const FIELD_OF_CHIP: Record<string, string> = {
  intent: 'intent',
  description: 'description',
  amount: 'amount',
  payment: 'paymentMethod',
  installments: 'totalInstallments',
  category: 'category',
  day: 'day',
  target: 'target',
};

function usesCard(intent: CaptureIntent, fields: CaptureFields) {
  if (intent === 'installment' || intent === 'cardBill') return true;
  if (intent !== 'variableExpense' && intent !== 'fixedExpense') return false;
  return (fields.paymentMethod || defaultPaymentMethod(intent, fields)) === 'cartao';
}

/** Categorias na ordem do tipo: gasto começa pelas do dia a dia, fixa pelas de conta. */
function orderedCategories(intent: CaptureIntent, categories: Record<string, string>) {
  const entries = Object.entries(categories);
  if (intent !== 'variableExpense') return entries;
  const daily = Object.keys(VARIABLE_CATEGORIES)
    .filter((value) => value in categories)
    .map((value) => [value, categories[value]] as [string, string]);
  return [...daily, ...entries.filter(([value]) => !(value in VARIABLE_CATEGORIES))];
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

function saveError(reason: string | undefined, fields: CaptureFields) {
  if (reason === 'unknown-intent') return t('review.unknownIntent');
  if (reason === 'missing:day' && fields.dateInvalid)
    return invalidDateText(fields.dateInvalidText);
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
  if (
    (intent === 'variableExpense' || intent === 'fixedExpense') &&
    fields.paymentMethod === 'cartao' &&
    !fields.card
  ) {
    missing.push('card');
  }
  if (
    (intent === 'variableExpense' || intent === 'fixedExpense') &&
    fields.askPayment &&
    !fields.paymentMethod
  ) {
    missing.push('paymentMethod');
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
  focusField,
  onAddCard,
}: CaptureReviewModalProps) {
  const [intent, setIntent] = useState<CaptureIntent>('unknown');
  const [fields, setFields] = useState<CaptureFields>({});
  const [error, setError] = useState('');
  const [attempted, setAttempted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorId = useId();

  // Rascunho novo: o formulário recomeça já no primeiro render (não num efeito depois), para
  // o diálogo abrir mostrando os campos do tipo certo e focar o campo pedido.
  const [loadedDraft, setLoadedDraft] = useState<CaptureDraft | null>(null);
  if (draft && draft !== loadedDraft) {
    setLoadedDraft(draft);
    setIntent(
      draft.intent === 'unknown' ? draft.alternatives[0] || 'variableExpense' : draft.intent
    );
    setFields(draft.fields);
    setError('');
    setAttempted(false);
  }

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
  const missing = editedDraft?.missingFields ?? [];
  const onlyInvalidDate =
    missing.length === 1 && missing[0] === 'day' && Boolean(editedDraft?.fields.dateInvalid);
  const missingMessage = onlyInvalidDate
    ? invalidDateText(fields.dateInvalidText)
    : missing.length
      ? t('review.missing', { fields: missing.map(missingLabel).join(', ') })
      : '';
  const required = new Set([
    ...requiredFields(intent, {}),
    ...(usesCard(intent, fields) ? ['card'] : []),
    ...(fields.askPayment && FIELDS_BY_INTENT[intent].includes('paymentMethod')
      ? ['paymentMethod']
      : []),
  ]);
  const shown = new Set(
    FIELDS_BY_INTENT[intent].filter((key) => key !== 'card' || usesCard(intent, fields))
  );
  // Foco: o campo do chip tocado; senão o primeiro que falta (o cartão de um cupom no crédito).
  const autofocusKey = focusField
    ? focusField === 'payment' && usesCard(intent, fields)
      ? 'card'
      : FIELD_OF_CHIP[focusField]
    : draft?.missingFields.find((key) => shown.has(key) || key === 'intent');
  const unknownCard = fields.unknownCard && !fields.card ? String(fields.unknownCard) : '';
  const cardNameOf = (id: unknown) => {
    const card = captureContext.cards.find((item) => item.id === id);
    return card ? normalizeCardName(card.name) : '';
  };
  const targetOptions = [
    ...(captureContext.paymentTargets ?? []),
    // Cartões sem fatura listada também podem ser marcados como pagos.
    ...captureContext.cards
      .filter(
        (card) =>
          !(captureContext.paymentTargets ?? []).some(
            (target) => target.type === 'cardBill' && target.id === card.id
          )
      )
      .map((card) => ({
        id: card.id,
        label: normalizeCardName(card.name),
        type: 'cardBill' as const,
      })),
  ];
  const headerName = fields.description
    ? capitalizeFirst(String(fields.description))
    : intent === 'cardBill' && fields.card
      ? cardNameOf(fields.card)
      : '';
  const headerAmount = Number(fields.amount || 0);
  const header = headerName
    ? headerAmount > 0
      ? t('review.headerAmount', {
          type: t(`intent.${intent}` as CaptureMessageKey),
          name: headerName,
          amount: formatBRL(headerAmount),
        })
      : t('review.header', { type: t(`intent.${intent}` as CaptureMessageKey), name: headerName })
    : t(`intent.${intent}` as CaptureMessageKey);
  const showMissing = attempted && missing.length > 0;

  /** Atributos de validação do campo: obrigatório, inválido (após tentar salvar) e a mensagem. */
  const fieldProps = (key: string) => ({
    'data-field': key,
    ...(autofocusKey === key ? { 'data-autofocus': true } : {}),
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
      // Escolheu um cartão cadastrado: o aviso do cartão não cadastrado sai.
      if (key === 'card' && value) delete next.unknownCard;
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
    const fallback = target
      ? undefined
      : targetOptions.find((item) => `${item.type}:${item.id}` === value);
    const chosen = target ?? fallback;
    setFields((prev) => ({
      ...prev,
      paymentTarget: chosen?.id || '',
      paymentTargetType: chosen?.type || '',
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
      setError(saveError(result.reason, editedDraft.fields));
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
        <div className="capture-review-preview">
          <strong>{header}</strong>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>{t('review.type')}</span>
            <select
              {...fieldProps('intent')}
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
          {shown.has('description') ? (
            <label className="field">
              {label(t('review.description'), 'description')}
              <input
                {...fieldProps('description')}
                value={String(fields.description || '')}
                onChange={(event) => updateField('description', event.target.value)}
              />
            </label>
          ) : null}
        </div>

        <div className="form-grid tri">
          {shown.has('amount') ? (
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
          ) : null}
          {shown.has('totalInstallments') ? (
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
          ) : null}
          {shown.has('day') ? (
            <label className="field">
              {label(intent === 'fixedExpense' ? t('review.dueDay') : t('review.day'), 'day')}
              <input
                {...fieldProps('day')}
                type="number"
                min="1"
                max="31"
                value={String(fields.day || '')}
                onChange={(event) => updateField('day', event.target.value)}
              />
            </label>
          ) : null}
        </div>
        {shown.has('day') && fields.dateInvalid ? (
          <p className="capture-review-note warn">{invalidDateText(fields.dateInvalidText)}</p>
        ) : null}

        {shown.has('category') || shown.has('paymentMethod') || shown.has('card') ? (
          <div className="form-grid tri">
            {shown.has('category') ? (
              <label className="field">
                <span>{t('review.category')}</span>
                <select
                  {...fieldProps('category')}
                  value={String(fields.category || 'outro')}
                  onChange={(event) => updateField('category', event.target.value)}
                >
                  {orderedCategories(intent, captureContext.categories).map(([value, name]) => (
                    <option key={value} value={value}>
                      {sentenceCase(name)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {shown.has('paymentMethod') ? (
              <label className="field">
                {label(t('review.payment'), 'paymentMethod')}
                <select
                  {...fieldProps('paymentMethod')}
                  value={String(
                    fields.paymentMethod ||
                      (fields.askPayment ? '' : defaultPaymentMethod(intent, fields))
                  )}
                  onChange={(event) => updateField('paymentMethod', event.target.value)}
                >
                  {fields.askPayment && !fields.paymentMethod ? (
                    <option value="">{t('review.select')}</option>
                  ) : null}
                  {captureContext.paymentMethods.map((method) => (
                    <option key={method} value={method}>
                      {isPaymentMethod(method) ? PAYMENT_METHOD_LABELS[method] : method}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {shown.has('card') ? (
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
                      {normalizeCardName(card.name)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
        {fields.askPayment && !fields.paymentMethod && shown.has('paymentMethod') ? (
          <p className="capture-review-note warn">{t('review.choosePayment')}</p>
        ) : null}
        {unknownCard && shown.has('card') ? (
          <div className="capture-review-note warn capture-review-unknown">
            <span>{t('review.unknownCard', { name: unknownCard })}</span>
            {onAddCard ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onAddCard(unknownCard)}
              >
                {t('review.addCard', { name: unknownCard })}
              </button>
            ) : null}
          </div>
        ) : shown.has('card') &&
          !fields.card &&
          (intent === 'variableExpense' || intent === 'fixedExpense') ? (
          <p className="capture-review-note warn">{t('review.chooseCard')}</p>
        ) : null}

        {shown.has('target') ? (
          <label className="field">
            {label(t('review.target'), 'target')}
            <select
              {...fieldProps('target')}
              value={
                fields.paymentTarget && fields.paymentTargetType
                  ? `${fields.paymentTargetType}:${fields.paymentTarget}`
                  : fields.card
                    ? `cardBill:${String(fields.card)}`
                    : ''
              }
              onChange={(event) => updatePaymentTarget(event.target.value)}
            >
              <option value="">{t('review.select')}</option>
              {targetOptions.map((target) => (
                <option key={`${target.type}:${target.id}`} value={`${target.type}:${target.id}`}>
                  {target.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {shown.has('recurring') ? (
          <label className="field capture-review-checkbox">
            <input
              type="checkbox"
              checked={fields.recurring === true}
              onChange={(event) => updateField('recurring', event.target.checked)}
            />
            <span>{t('review.recurring')}</span>
          </label>
        ) : null}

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
