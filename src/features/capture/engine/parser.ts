import { parseAmount } from './amountParser';
import { cardWords, findUnknownBank } from './bankWords';
import { matchCard } from './cardMatcher';
import { classifyCategory } from './categoryClassifier';
import { inferBaseConfidence } from './confidence';
import { parseCaptureDate } from './dateParser';
import { parseDescription } from './descriptionParser';
import { parseInstallment } from './installmentParser';
import { detectCaptureIntent } from './intentDetector';
import { parsePaymentMethod } from './paymentParser';
import { applyCapturePreferences } from './preferences';
import { findPaymentTarget } from './paymentTargetMatcher';
import { parseRecurrence } from './recurrenceParser';
import { hasPaymentStatusSignal } from './paymentLanguage';
import { normalizeCaptureText } from './tokenizer';

const hasPaymentSignal = (text: string) =>
  hasPaymentStatusSignal(` ${normalizeCaptureText(text)} `);
import type { CaptureContext, CaptureDraft, CaptureResult } from './types';

const UNKNOWN_DESTINATION_LABEL = 'Revisar lançamento';

function createCaptureId() {
  const random = Math.random().toString(36).slice(2, 9);
  return `capture_${Date.now().toString(36)}_${random}`;
}

export function createCaptureDraft(rawText: string): CaptureDraft {
  const normalizedText = rawText.trim();

  return {
    id: createCaptureId(),
    rawText: normalizedText,
    intent: 'unknown',
    confidence: 'low',
    warnings: normalizedText ? [] : ['Informe uma descrição para capturar.'],
    fields: {},
    missingFields: normalizedText ? [] : ['rawText'],
    alternatives: [],
  };
}

const DATED_INTENTS = new Set(['variableExpense', 'installment']);
const PAYABLE_WITH_METHOD = new Set(['variableExpense', 'fixedExpense']);
export const INVALID_DATE_WARNING = 'Data inválida: confira o dia.';
export const DOUBTFUL_AMOUNT_WARNING = 'Valor entre palavras: confira se é mesmo o valor.';
export const UNKNOWN_CARD_WARNING = 'Cartão não cadastrado: cadastre ou escolha outro.';
export const CARD_CHOICE_WARNING = 'Crédito sem cartão: escolha o cartão.';

export function parseCaptureInput(rawText: string, context: CaptureContext): CaptureResult {
  const draft = createCaptureDraft(rawText);
  const amount = parseAmount(draft.rawText, cardWords(context.cards));
  const recurrence = parseRecurrence(draft.rawText);
  const card = matchCard(draft.rawText, context.cards);
  const parsedDate = parseCaptureDate(draft.rawText, context.currentMonthKey, {
    today: context.today,
    hasCard: Boolean(card),
  });
  const installment = parseInstallment(draft.rawText, { hasCard: Boolean(card) });
  const paymentMethod = parsePaymentMethod(draft.rawText, context.paymentMethods);
  const targetMatch = findPaymentTarget(draft.rawText, context);
  const paymentTarget = targetMatch.target;
  const category = classifyCategory(draft.rawText, context.categories);
  const description = parseDescription(draft.rawText, context.cards);
  // Banco citado sem cartão cadastrado ("mercado 230 nubank" sem o Nubank): avisa em vez de
  // virar Pix com "nubank" no nome (DADOS-10).
  const unknownBank = card ? null : findUnknownBank(draft.rawText, context.cards);

  if (amount?.negative) draft.fields.amountNegative = true;
  else if (amount?.zero) draft.fields.amountZero = true;
  else if (amount) draft.fields.amount = amount.amount;
  if (amount?.doubtful) draft.fields.amountDoubt = true;
  if (description) draft.fields.description = description;
  if (parsedDate?.day) draft.fields.day = parsedDate.day;
  if (parsedDate?.date) draft.fields.date = parsedDate.date;
  if (parsedDate?.invalid) draft.fields.dateInvalid = true;
  if (parsedDate?.invalid && parsedDate.text) draft.fields.dateInvalidText = parsedDate.text;
  if (recurrence) draft.fields.recurring = recurrence.recurring;
  if (installment) {
    draft.fields.totalInstallments = installment.totalInstallments;
    if (installment.amount) {
      draft.fields.amount = installment.amount;
    }
    if (installment.amountRole) {
      draft.fields.amountRole = installment.amountRole;
    }
    if (installment.currentInstallment) {
      draft.fields.currentInstallment = installment.currentInstallment;
    }
  }
  if (paymentMethod) draft.fields.paymentMethod = paymentMethod;
  if (paymentTarget) {
    draft.fields.paymentTarget = paymentTarget.id;
    draft.fields.paymentTargetType = paymentTarget.type;
  }
  if (card) draft.fields.card = card.id;
  if (category) draft.fields.category = category;
  if (unknownBank && (!paymentMethod || paymentMethod === 'cartao')) {
    draft.fields.unknownCard = unknownBank;
  }
  draft.fields = applyCapturePreferences(draft.rawText, draft.fields, context);
  if (draft.fields.unknownCard) {
    // O cartão escrito não existe: nem o cartão aprendido nem outra forma ficam no lugar.
    delete draft.fields.card;
    draft.fields.paymentMethod = 'cartao';
  }
  // "uber 15 crédito": com um cartão só, é ele; com vários, a pessoa escolhe (DADOS-05/07).
  if (draft.fields.paymentMethod === 'cartao' && !draft.fields.card && !draft.fields.unknownCard) {
    if (context.cards.length === 1) draft.fields.card = context.cards[0].id;
  }
  // "paguei …" só marca o que foi nomeado (DADOS-04): um cartão aprendido pelo histórico
  // não vira fatura paga; nome de conta e de cartão empatados vão para a conferência.
  if (hasPaymentSignal(draft.rawText)) {
    if (!card || targetMatch.ambiguous) delete draft.fields.card;
    if (paymentTarget && paymentTarget.type !== 'cardBill') delete draft.fields.card;
  }
  draft.confidence = inferBaseConfidence(draft.fields);
  const detection = detectCaptureIntent(draft, context);
  draft.intent = detection.intent;
  draft.confidence = detection.confidence;
  draft.alternatives = detection.alternatives;
  draft.missingFields = detection.missingFields;
  draft.warnings = detection.warnings;
  // Gasto ou fixa no Pix, débito ou boleto não fica com cartão escondido no registro
  // (sairia "Pix" na lista e ficaria fora da fatura): a forma escrita vence.
  if (
    PAYABLE_WITH_METHOD.has(draft.intent) &&
    draft.fields.card &&
    draft.fields.paymentMethod &&
    draft.fields.paymentMethod !== 'cartao'
  ) {
    delete draft.fields.card;
  }
  if (draft.intent === 'variableExpense' && draft.fields.paymentMethod === 'cartao') {
    if (!draft.fields.card) {
      draft.warnings = [
        ...draft.warnings,
        draft.fields.unknownCard ? UNKNOWN_CARD_WARNING : CARD_CHOICE_WARNING,
      ];
      if (!draft.missingFields.includes('card')) {
        draft.missingFields = [...draft.missingFields, 'card'];
      }
      if (draft.confidence === 'high') draft.confidence = 'medium';
    }
  }
  if (draft.fields.amountDoubt && draft.intent !== 'unknown') {
    draft.warnings = [...draft.warnings, DOUBTFUL_AMOUNT_WARNING];
    if (draft.confidence === 'high') draft.confidence = 'medium';
  }
  // Data que não existe (31/11, 29/02 fora de ano bissexto): nada de gravar "hoje" em
  // silêncio nem uma data impossível; vai para a conferência pedindo o dia.
  if (draft.fields.dateInvalid && DATED_INTENTS.has(draft.intent)) {
    draft.warnings = [...draft.warnings, INVALID_DATE_WARNING];
    if (!draft.missingFields.includes('day')) draft.missingFields = [...draft.missingFields, 'day'];
  }

  return {
    draft,
    executable: false,
    destinationLabel: UNKNOWN_DESTINATION_LABEL,
  };
}
