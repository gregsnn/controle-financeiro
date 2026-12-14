import { PAYMENT_METHOD_LABELS, isPaymentMethod } from '../../../shared/domain/constants';
import { formatBRL } from '../../../shared/lib/format/currency';
import {
  formatDayMonth,
  formatMonthName,
  formatWeekdayDate,
} from '../../../shared/lib/format/intl';
import { paymentLabel, sentenceCase } from '../../../shared/lib/format/labels';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { installmentStartMonthFrom, installmentValueFrom } from '../engine/executor';
import type { CaptureContext, CaptureDraft } from '../engine/types';
import { t, type CaptureMessageKey } from '../i18n';

/** Linha da conferência: rótulo, valor entendido e, quando duvidoso, o motivo. */
export interface ParsedRow {
  key: string;
  label: string;
  value: string;
  reason?: string;
  doubt: boolean;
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
  if (today.slice(0, 7) !== context.currentMonthKey) return draft;
  return {
    ...draft,
    fields: { ...draft.fields, date: today, day: draft.fields.day ?? Number(today.slice(8, 10)) },
  };
}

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
  const method = String(draft.fields.paymentMethod || '');
  return paymentLabel({ paymentMethod: card ? 'cartao' : method, card }, cardNames(context));
}

function dayValue(date: string, today?: string) {
  return date === today
    ? t('value.today', { date: formatDayMonth(date) })
    : formatWeekdayDate(date);
}

/** O que o sheet mostra como "Entendi assim": cada campo, com os duvidosos marcados. */
export function buildParsedRows(draft: CaptureDraft, context: CaptureContext): ParsedRow[] {
  const { fields, intent } = draft;
  const missing = new Set(draft.missingFields);
  const rows: ParsedRow[] = [];
  const row = (key: string, label: string, value: string | null, reason?: string) =>
    rows.push({
      key,
      label,
      value: value ?? t('value.missing'),
      reason,
      doubt: value === null || reason !== undefined,
    });

  // Gasto e parcelamento se explicam pelos outros campos (como no protótipo).
  if (intent !== 'variableExpense' && intent !== 'installment') {
    row(
      'intent',
      t('field.intent'),
      t(`intent.${intent}` as CaptureMessageKey),
      intent === 'unknown' ? t('reason.unknownIntent') : undefined
    );
  }

  if (intent !== 'cardBill' && intent !== 'markAsPaid') {
    row(
      'description',
      t('field.what'),
      fields.description
        ? sentenceCase(String(fields.description))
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
    const target = context.paymentTargets?.find((item) => item.id === fields.paymentTarget);
    const card = fields.card ? cardNames(context)[String(fields.card)] : undefined;
    row('target', t('field.target'), target?.label ?? card ?? null);
  } else if (intent !== 'revenue') {
    const needsCard = missing.has('card');
    row(
      'payment',
      fields.card || needsCard ? t('field.card') : t('field.payment'),
      needsCard ? null : paymentOf(draft, context)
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
      fields.totalInstallments
        ? t('reason.firstInstallment', { month: formatMonthName(installment.startMonth) })
        : undefined
    );
  }

  if (intent === 'variableExpense' || intent === 'fixedExpense' || intent === 'installment') {
    const category = String(fields.category || 'outro');
    row(
      'category',
      t('field.category'),
      sentenceCase(context.categories[category] ?? category),
      // Categoria vem do nome (ou do histórico): sempre vale conferir, salvo "outro".
      fields.category && category !== 'outro' ? t('reason.deduced') : undefined
    );
  }

  if (intent === 'fixedExpense') {
    row(
      'day',
      t('field.dueDay'),
      fields.day ? t('value.monthly', { day: Number(fields.day) }) : null
    );
  } else if (DATED_INTENTS.has(intent) && fields.date) {
    row('day', t('field.day'), dayValue(String(fields.date), context.today));
  }

  return rows.filter((item) => item.value !== '');
}

/** "Mercado, R$ 230,00 em 3x no Nubank" / "Jantar, R$ 180,00 no Pix". */
export function savedText(draft: CaptureDraft, context: CaptureContext, fallback: string): string {
  const { fields, intent } = draft;
  if (!['variableExpense', 'installment', 'fixedExpense'].includes(intent) || !fields.amount) {
    return fallback;
  }
  const name = fields.description
    ? sentenceCase(String(fields.description))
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
