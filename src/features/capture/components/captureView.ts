import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '../../../shared/domain/constants';
import { formatBRL } from '../../../shared/lib/format/currency';
import {
  formatDayMonth,
  formatMonthName,
  formatWeekdayDate,
} from '../../../shared/lib/format/intl';
import { capitalizeFirst, paymentLabel, sentenceCase } from '../../../shared/lib/format/labels';
import { normalizeCardName } from '../../../shared/lib/i18n';
import {
  defaultPaymentMethod,
  installmentStartMonthFrom,
  installmentValueFrom,
} from '../engine/executor';
import type { CaptureContext, CaptureDraft, CapturePaymentTarget } from '../engine/types';
import { t, type CaptureMessageKey } from '../i18n';

/**
 * O que fazer quando a frase descreve uma receita ou fixa que já existe (DADOS-02):
 * marcar como recebida/paga (padrão), marcar e usar o valor digitado só neste mês,
 * ou criar outro item mesmo assim.
 */
export type ExistingChoice = 'mark' | 'month' | 'create';

/** O valor digitado é diferente do valor do item no mês? */
export function existingAmountDiffers(draft: CaptureDraft, target: CapturePaymentTarget) {
  const amount = Number(draft.fields.amount || 0);
  return amount > 0 && target.amount !== undefined && Math.abs(amount - target.amount) >= 0.005;
}

/** Troca "criar receita/fixa" por "marcar a que já existe" (com o valor do mês, se pedido). */
export function toExistingDraft(
  draft: CaptureDraft,
  target: CapturePaymentTarget,
  choice: ExistingChoice
): CaptureDraft {
  if (choice === 'create') return draft;
  const amount = Number(draft.fields.amount || 0);
  return {
    ...draft,
    intent: 'markAsPaid',
    confidence: 'high',
    missingFields: [],
    warnings: [],
    alternatives: [draft.intent],
    fields: {
      ...draft.fields,
      paymentTarget: target.id,
      paymentTargetType: target.type,
      existingOf: draft.intent,
      existingLabel: target.label,
      monthAmount: choice === 'month' && existingAmountDiffers(draft, target) ? amount : undefined,
    },
  };
}

/** Linha da conferência: rótulo, valor entendido e, quando duvidoso, o motivo. */
export interface ParsedRow {
  key: string;
  label: string;
  value: string;
  reason?: string;
  doubt: boolean;
  /** Categoria (para o ícone e a cor do chip). */
  category?: string;
  /** Cartão do pagamento (o chip fica na cor do banco). */
  cardId?: string;
  /** Dúvida leve: a categoria veio do nome; o chip não ganha o alerta. */
  soft?: boolean;
}

const DATED_INTENTS = new Set(['variableExpense', 'installment']);

const toNumber = (token: string) => Number(token.replace(/\./g, '').replace(',', '.'));

/**
 * O motor às vezes deixa o valor na descrição ("mercado 230" em "mercado 230 nubank").
 * A captura tira da descrição o número igual ao valor entendido; o resto fica.
 */
export function withCleanDescription(draft: CaptureDraft): CaptureDraft {
  const description = String(draft.fields.description || '');
  const amount = Number(draft.fields.amount || 0);
  if (!description || !amount) return draft;
  const tokens = description.split(/\s+/);
  const kept = tokens.filter((token) => !/^\d[\d.,]*$/.test(token) || toNumber(token) !== amount);
  if (kept.length === tokens.length || kept.length === 0) return draft;
  return { ...draft, fields: { ...draft.fields, description: kept.join(' ') } };
}

/**
 * Sem data na frase, o gasto é de hoje (quando o mês visto é o de hoje). O motor
 * usaria o dia 1; aqui a captura assume o que a pessoa vê no sheet ("Hoje, 14 de …").
 */
export function withDefaultDate(draft: CaptureDraft, context: CaptureContext): CaptureDraft {
  const today = context.today;
  if (!today || draft.fields.date || !DATED_INTENTS.has(draft.intent)) return draft;
  // Data inválida na frase: pedir o dia, não trocar por hoje em silêncio.
  if (draft.fields.dateInvalid) return draft;
  if (today.slice(0, 7) !== context.currentMonthKey) return draft;
  return {
    ...draft,
    fields: { ...draft.fields, date: today, day: draft.fields.day ?? Number(today.slice(8, 10)) },
  };
}

/**
 * Forma de pagamento padrão gravada já no rascunho: o sheet, a conferência e o executor
 * mostram e gravam a mesma (fixa sem forma dizia "Pix" e gravava "Boleto").
 */
export function withDefaultPayment(draft: CaptureDraft): CaptureDraft {
  if (draft.fields.paymentMethod || !PAYABLE_INTENTS.has(draft.intent)) return draft;
  return {
    ...draft,
    fields: { ...draft.fields, paymentMethod: defaultPaymentMethod(draft.intent, draft.fields) },
  };
}

const PAYABLE_INTENTS = new Set(['variableExpense', 'fixedExpense', 'installment']);

function cardNames(context: CaptureContext): Record<string, string> {
  return Object.fromEntries(
    context.cards.map((card) => [card.id, normalizeCardName(card.name || card.id)])
  );
}

export interface InstallmentInfo {
  count: number;
  value: number;
  total: number;
  startMonth: string;
}

export function installmentInfo(draft: CaptureDraft, context: CaptureContext): InstallmentInfo {
  const count = Number(draft.fields.totalInstallments || 1);
  const value = installmentValueFrom(draft);
  return {
    count,
    value,
    total: Math.round(value * count * 100) / 100,
    startMonth: installmentStartMonthFrom(draft, {
      currentMonthKey: context.currentMonthKey,
      cards: context.cards,
    }),
  };
}

function paymentOf(draft: CaptureDraft, context: CaptureContext) {
  const card = draft.fields.card ? String(draft.fields.card) : '';
  const method = String(
    draft.fields.paymentMethod || defaultPaymentMethod(draft.intent, draft.fields)
  );
  return paymentLabel({ paymentMethod: card ? 'cartao' : method, card }, cardNames(context));
}

function dayValue(date: string, today?: string) {
  return date === today
    ? t('value.today', { date: formatDayMonth(date) })
    : formatWeekdayDate(date);
}

/**
 * Motivo da linha de parcelas: "3/10" é a 3ª parcela (não a 1ª), e sem dizer se o valor
 * é da parcela ou o total ("iphone 3/10 500") o valor fica em dúvida.
 */
function installmentReason(draft: CaptureDraft, info: InstallmentInfo): string {
  const current = Number(draft.fields.currentInstallment || 1);
  const month = formatMonthName(info.startMonth);
  const when =
    current > 1
      ? t('reason.nthInstallment', { n: current, month })
      : t('reason.firstInstallment', { month });
  return draft.fields.currentInstallment && !draft.fields.amountRole
    ? `${t('reason.installmentAmount')} ${when}`
    : when;
}

/** O que o sheet mostra como "Entendi assim": cada campo, com os duvidosos marcados. */
export function buildParsedRows(draft: CaptureDraft, context: CaptureContext): ParsedRow[] {
  const { fields, intent } = draft;
  const missing = new Set(draft.missingFields);
  const rows: ParsedRow[] = [];
  const row = (
    key: string,
    label: string,
    value: string | null,
    reason?: string,
    meta: Pick<ParsedRow, 'category' | 'cardId' | 'soft'> = {}
  ) =>
    rows.push({
      key,
      label,
      value: value ?? t('value.missing'),
      reason,
      doubt: value === null || reason !== undefined,
      ...meta,
    });

  // Gasto e parcelamento se explicam pelos outros campos (como no protótipo).
  if (intent !== 'variableExpense' && intent !== 'installment') {
    row(
      'intent',
      t('field.intent'),
      intent === 'markAsPaid' && fields.paymentTargetType === 'revenue'
        ? t('intent.markAsReceived')
        : t(`intent.${intent}` as CaptureMessageKey),
      intent === 'unknown' ? t('reason.unknownIntent') : undefined
    );
  }

  if (intent !== 'cardBill' && intent !== 'markAsPaid') {
    row(
      'description',
      t('field.what'),
      fields.description
        ? capitalizeFirst(String(fields.description))
        : missing.has('description')
          ? null
          : ''
    );
  }

  const installment = intent === 'installment' ? installmentInfo(draft, context) : null;
  if (intent !== 'markAsPaid') {
    const amount = installment && fields.amount ? installment.total : Number(fields.amount || 0);
    row('amount', t('field.amount'), amount > 0 ? formatBRL(amount) : null);
  }

  if (intent === 'markAsPaid') {
    const target = paidTarget(draft, context);
    const card = fields.card ? cardNames(context)[String(fields.card)] : undefined;
    row(
      'target',
      t('field.target'),
      target ? targetText(target) : (card ?? null),
      target?.type === 'cardBill' && target.open
        ? target.closesDay
          ? t('reason.billOpen', { day: target.closesDay })
          : t('reason.billOpenMonth')
        : undefined,
      target?.type === 'cardBill' ? { cardId: target.id } : {}
    );
  } else if (intent !== 'revenue') {
    const needsCard = missing.has('card');
    row(
      'payment',
      fields.card || needsCard ? t('field.card') : t('field.payment'),
      needsCard ? null : paymentOf(draft, context),
      undefined,
      fields.card && !needsCard ? { cardId: String(fields.card) } : {}
    );
  }

  if (installment) {
    row(
      'installments',
      t('field.installments'),
      fields.totalInstallments
        ? t('value.installments', {
            count: installment.count,
            amount: formatBRL(installment.value),
          })
        : null,
      fields.totalInstallments ? installmentReason(draft, installment) : undefined
    );
  }

  if (intent === 'variableExpense' || intent === 'fixedExpense' || intent === 'installment') {
    const category = String(fields.category || 'outro');
    row(
      'category',
      t('field.category'),
      sentenceCase(context.categories[category] ?? category),
      // Categoria vem do nome (ou do histórico): sempre vale conferir, salvo "outro".
      fields.category && category !== 'outro' ? t('reason.deduced') : undefined,
      { category, soft: true }
    );
  }

  if (intent === 'fixedExpense') {
    row(
      'day',
      t('field.dueDay'),
      fields.day ? t('value.monthly', { day: Number(fields.day) }) : null
    );
  } else if (DATED_INTENTS.has(intent) && fields.dateInvalid && !fields.date) {
    row('day', t('field.day'), null, t('reason.invalidDate'));
  } else if (DATED_INTENTS.has(intent) && fields.date) {
    row('day', t('field.day'), dayValue(String(fields.date), context.today));
  }

  return rows.filter((item) => item.value !== '');
}

/** "Mercado, R$ 230,00 em 3x no Nubank" / "Jantar, R$ 180,00 no Pix". */
export function savedText(draft: CaptureDraft, context: CaptureContext, fallback: string): string {
  const { fields, intent } = draft;
  if (intent === 'cardBill' && fields.amount && fields.card) {
    return t('impact.savedCardBill', {
      card: cardNames(context)[String(fields.card)] ?? String(fields.card),
      amount: formatBRL(Number(fields.amount)),
    });
  }
  if (intent === 'markAsPaid' && !fields.existingLabel) {
    const target = paidTarget(draft, context);
    if (target) return paidText(target);
  }
  if (intent === 'markAsPaid' && fields.existingLabel) {
    const name = String(fields.existingLabel);
    const base = t(
      fields.paymentTargetType === 'revenue' ? 'impact.savedReceived' : 'impact.savedPaid',
      {
        name,
      }
    );
    return fields.monthAmount
      ? `${base}${t('impact.savedMonthAmount', {
          amount: formatBRL(Number(fields.monthAmount)),
          month: formatMonthName(context.currentMonthKey),
        })}`
      : base;
  }
  if (intent === 'revenue' && fields.amount) {
    return t('impact.savedRevenue', {
      name: fields.description ? capitalizeFirst(String(fields.description)) : t('intent.revenue'),
      amount: formatBRL(Number(fields.amount)),
    });
  }
  if (!['variableExpense', 'installment', 'fixedExpense'].includes(intent) || !fields.amount) {
    return fallback;
  }
  const name = fields.description
    ? capitalizeFirst(String(fields.description))
    : t('impact.fallbackName');
  const card = fields.card ? cardNames(context)[String(fields.card)] : undefined;
  const method = String(fields.paymentMethod || '');
  const via =
    card ?? (method === 'pix' && isPaymentMethod(method) ? PAYMENT_METHOD_LABELS.pix : '');
  const base =
    intent === 'installment'
      ? (() => {
          const info = installmentInfo(draft, context);
          return t('impact.savedInstallment', {
            name,
            amount: formatBRL(info.total),
            count: info.count,
          });
        })()
      : t('impact.savedSimple', { name, amount: formatBRL(Number(fields.amount)) });
  return via ? `${base}${t('impact.via', { method: via })}` : base;
}

/** O item que "paguei …" vai marcar: o alvo nomeado ou, só com o cartão, a fatura dele. */
export function paidTarget(
  draft: CaptureDraft,
  context: CaptureContext
): CapturePaymentTarget | undefined {
  const { fields } = draft;
  const targets = context.paymentTargets ?? [];
  if (fields.paymentTarget) {
    return targets.find(
      (item) =>
        item.id === fields.paymentTarget &&
        (!fields.paymentTargetType || item.type === fields.paymentTargetType)
    );
  }
  if (fields.card) {
    return targets.find((item) => item.type === 'cardBill' && item.id === fields.card);
  }
  return undefined;
}

const KIND_KEYS = {
  cardBill: 'target.cardBill',
  fixedExpense: 'target.fixedExpense',
  installment: 'target.installment',
  revenue: 'target.revenue',
} as const;

/** "Fatura fechada do Inter, R$ 399,90" / "Conta Internet, R$ 119,90" (USO-18). */
export function targetText(target: CapturePaymentTarget): string {
  const what = t(KIND_KEYS[target.type], {
    name: target.label,
    detail: target.detail ?? t('target.billDefault'),
  });
  return target.amount !== undefined ? `${what}, ${formatBRL(target.amount)}` : what;
}

/** Confirmação depois de salvar: o item, o valor e o que foi marcado (USO-18). */
export function paidText(target: CapturePaymentTarget): string {
  return t(target.type === 'revenue' ? 'impact.markedReceived' : 'impact.markedPaid', {
    what: targetText(target),
  });
}
