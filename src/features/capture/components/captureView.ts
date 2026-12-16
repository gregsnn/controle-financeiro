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
  /** Forma de pagamento (pinta o chip: Pix, Débito, Dinheiro...). */
  method?: string;
  /** Só informa (data fora do mês visto): o chip mostra o motivo sem pedir conferência. */
  info?: boolean;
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
 * Sem data na frase, o gasto é de hoje. O motor usaria o dia 1 do mês visto; aqui a captura
 * assume o que a pessoa vê no sheet ("Hoje, 14 de …"). Vale também com outro mês aberto
 * (DADOS-08): quem só foi consultar novembro e anota "uber 10" gastou hoje; o chip do dia
 * mostra a data e avisa que fica fora do mês visto. Para outro dia, basta escrever a data.
 */
export function withDefaultDate(draft: CaptureDraft, context: CaptureContext): CaptureDraft {
  const today = context.today;
  if (!today || draft.fields.date || !DATED_INTENTS.has(draft.intent)) return draft;
  // Data inválida na frase: pedir o dia, não trocar por hoje em silêncio.
  if (draft.fields.dateInvalid) return draft;
  return {
    ...draft,
    fields: { ...draft.fields, date: today, day: Number(today.slice(8, 10)), dateDefault: true },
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

function methodOf(draft: CaptureDraft) {
  if (draft.fields.card) return 'cartao';
  return String(draft.fields.paymentMethod || defaultPaymentMethod(draft.intent, draft.fields));
}

function paymentOf(draft: CaptureDraft, context: CaptureContext) {
  const card = draft.fields.card ? String(draft.fields.card) : '';
  return paymentLabel({ paymentMethod: methodOf(draft), card }, cardNames(context));
}

/** Gasto sem valor e sem outro sinal: a tela é "Anotar gasto", então é gasto (USO-05). */
export function looksLikeExpense(draft: CaptureDraft) {
  return (
    draft.intent === 'unknown' &&
    draft.missingFields.length === 1 &&
    draft.missingFields[0] === 'amount'
  );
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
    meta: Pick<ParsedRow, 'category' | 'cardId' | 'soft' | 'method' | 'info'> = {}
  ) =>
    rows.push({
      key,
      label,
      // O chip vazio diz qual campo falta ("Falta o valor"), não só "Falta preencher".
      value: value ?? missingValue(key),
      reason,
      doubt: value === null || (reason !== undefined && !meta.info),
      ...meta,
    });
  const expense = looksLikeExpense(draft);

  // Gasto e parcelamento se explicam pelos outros campos (como no protótipo).
  if (intent !== 'variableExpense' && intent !== 'installment' && !expense) {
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
    row(
      'amount',
      t('field.amount'),
      amount > 0 ? formatBRL(amount) : null,
      amount > 0
        ? fields.amountDoubt
          ? t('reason.amountDoubt')
          : undefined
        : fields.amountZero
          ? t('reason.zeroAmount')
          : t('reason.noAmount')
    );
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
  } else if (intent !== 'revenue' && !(expense && !fields.paymentMethod)) {
    const needsCard = missing.has('card');
    const unknownCard = fields.unknownCard ? String(fields.unknownCard) : '';
    row(
      'payment',
      fields.card || needsCard ? t('field.card') : t('field.payment'),
      unknownCard
        ? t('value.unknownCard', { name: unknownCard })
        : needsCard
          ? null
          : paymentOf(draft, context),
      unknownCard
        ? t('reason.unknownCard', { name: unknownCard })
        : needsCard && fields.paymentMethod === 'cartao'
          ? t('reason.chooseCard')
          : undefined,
      fields.card && !needsCard ? { cardId: String(fields.card) } : { method: methodOf(draft) }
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
    row('day', t('field.day'), null, invalidDateText(fields.dateInvalidText));
  } else if (DATED_INTENTS.has(intent) && fields.date) {
    const date = String(fields.date);
    const outside = date.slice(0, 7) !== context.currentMonthKey;
    row(
      'day',
      t('field.day'),
      dayValue(date, context.today),
      outside
        ? t(fields.dateDefault ? 'reason.todayOutside' : 'reason.dateOutside', {
            month: formatMonthName(context.currentMonthKey),
            target: formatMonthName(date.slice(0, 7)),
          })
        : undefined,
      outside ? { info: true } : {}
    );
  }

  return rows.filter((item) => item.value !== '');
}

/** " no Pix", " em dinheiro", " no vale" (o cartão vai pelo nome; boleto não aparece). */
const VIA_KEYS: Record<string, CaptureMessageKey> = {
  pix: 'impact.viaPix',
  debito: 'impact.viaDebito',
  dinheiro: 'impact.viaDinheiro',
  vale: 'impact.viaVale',
};

const MISSING_VALUE_KEYS: Record<string, CaptureMessageKey> = {
  amount: 'value.missingAmount',
  payment: 'value.missingCard',
  intent: 'value.missingIntent',
  day: 'value.missingDay',
  target: 'value.missingTarget',
  description: 'value.missingDescription',
  installments: 'value.missingInstallments',
};

function missingValue(key: string) {
  return t(MISSING_VALUE_KEYS[key] ?? 'value.missing');
}

/** "31/02 não existe. Escolha outro dia." (USO-14) */
export function invalidDateText(written: unknown) {
  return written ? t('reason.invalidDateText', { date: String(written) }) : t('reason.invalidDate');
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
  const viaMethod = VIA_KEYS[method];
  const via = card ?? (viaMethod ? null : '');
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
  if (via) return `${base}${t('impact.via', { method: via })}`;
  return viaMethod ? `${base}${t(viaMethod)}` : base;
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

/** Gasto recente oferecido para repetir (DADOS-09 / USO-17). */
export interface RecentExpense {
  key: string;
  /** "Pizza · R$ 30,00 · Nubank": nome do cartão, nunca o código interno. */
  label: string;
  /** Frase que o Anotar entende de novo ("Pizza 30,00 Nubank"). */
  text: string;
}

interface RecentSource {
  id: string;
  name: string;
  amount: number;
  date: string;
  paymentMethod: string;
  card?: string | null;
  updatedAt?: string;
  deletedAt?: string | null;
}

/** Palavra que o Anotar lê como a forma de pagamento. */
const METHOD_WORDS: Record<string, string> = {
  pix: 'pix',
  debito: 'débito',
  boleto: 'boleto',
  dinheiro: 'dinheiro',
  vale: 'vale',
};

/**
 * Os últimos gastos diferentes (nome, valor e pagamento), do mais recente para o mais antigo.
 * A frase usa o nome do cartão e a forma de pagamento escrita, para voltar igual.
 */
export function recentExpenses(
  items: readonly RecentSource[],
  cards: CaptureContext['cards'],
  limit = 3
): RecentExpense[] {
  const names = cardNames({ cards } as CaptureContext);
  const sorted = items
    .filter((item) => !item.deletedAt && item.name.trim() && Number(item.amount) > 0)
    .slice()
    .sort(
      (a, b) =>
        String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')) ||
        b.date.localeCompare(a.date)
    );
  const seen = new Set<string>();
  const result: RecentExpense[] = [];
  for (const item of sorted) {
    const card = item.paymentMethod === 'cartao' && item.card ? names[item.card] : undefined;
    // Cartão que não existe mais: a frase não voltaria igual.
    if (item.paymentMethod === 'cartao' && !card) continue;
    const name = capitalizeFirst(item.name.trim());
    const amount = Number(item.amount);
    const key = `${name.toLowerCase()}|${amount}|${item.paymentMethod}|${card ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const paymentShown = card ?? paymentLabel({ paymentMethod: item.paymentMethod }, names);
    const word = card ?? METHOD_WORDS[item.paymentMethod] ?? '';
    result.push({
      key,
      label: `${name} · ${formatBRL(amount)} · ${paymentShown}`,
      text: [name, amount.toFixed(2).replace('.', ','), word].filter(Boolean).join(' '),
    });
    if (result.length >= limit) break;
  }
  return result;
}
