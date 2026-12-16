import type { CaptureDraft, CaptureFields, CaptureIntent } from './types';
import type { CardBillItem } from '../../../shared/domain/types';
import { capitalizeFirst } from '../../../shared/lib/format/labels';

/**
 * Forma de pagamento quando a frase não diz: cartão se há cartão; fixa (conta do mês)
 * em boleto; o resto em Pix. Usada pelo sheet, pela conferência e pela gravação.
 */
export function defaultPaymentMethod(intent: CaptureIntent | string, fields: CaptureFields) {
  if (fields.card) return 'cartao';
  return intent === 'fixedExpense' ? 'boleto' : 'pix';
}

/** Campos de um gasto para o formulário completo ("preencher campo a campo", TELAS-09). */
export interface ExpensePrefill {
  name: string;
  amount: number | null;
  date: string;
  category: string;
  paymentMethod: string;
  card: string | null;
}

/**
 * O que o Anotar entendeu, nos mesmos padrões da gravação: sem forma escrita, cartão se há
 * cartão na frase, senão Pix; sem data, hoje; sem categoria, a sugerida pelo nome.
 */
export function expensePrefill(draft: CaptureDraft | null, today: string): ExpensePrefill {
  const fields = draft?.fields ?? {};
  const paymentMethod = String(
    fields.paymentMethod || defaultPaymentMethod('variableExpense', fields)
  );
  const amount = Number(fields.amount || 0);
  return {
    name: draft ? descriptionFrom(draft) : '',
    amount: amount > 0 ? amount : null,
    date: String(fields.date || today),
    category: String(fields.category || 'outro'),
    paymentMethod,
    card: paymentMethod === 'cartao' && fields.card ? String(fields.card) : null,
  };
}

export interface CaptureExecutorActions {
  addVariableExpense: (payload: Record<string, unknown>) => void | Promise<void>;
  addFixedExpense: (payload: Record<string, unknown>) => void | Promise<void>;
  addInstallment: (payload: Record<string, unknown>) => void | Promise<void>;
  addRevenue: (payload: Record<string, unknown>) => void | Promise<void>;
  setMonthCardBill: (cardId: string, amount: number) => void | Promise<void>;
  setCardBillPaid: (cardId: string, paid: boolean) => void | Promise<void>;
  setFixedExpensePaid: (itemId: string, paid: boolean) => void | Promise<void>;
  setInstallmentPaid: (itemId: string, paid: boolean) => void | Promise<void>;
  setRevenueReceived: (itemId: string, received: boolean) => void | Promise<void>;
  /** Valor só do mês visto (receita ou fixa que já existe, com valor diferente). */
  setRevenueMonthAmount?: (itemId: string, amount: number | null) => void | Promise<void>;
  setFixedExpenseMonthAmount?: (itemId: string, amount: number | null) => void | Promise<void>;
}

export interface CaptureExecutionContext {
  currentMonthKey: string;
  cards?: CardBillItem[];
}

export interface CaptureExecutionResult {
  executed: boolean;
  reason?: string;
}

function amountFrom(draft: CaptureDraft) {
  return Number(draft.fields.amount || 0);
}

/** Grava o nome como o sheet mostra ("padaria" → "Padaria"). */
function descriptionFrom(draft: CaptureDraft) {
  const description = String(draft.fields.description || '')
    .replace(/\s+/g, ' ')
    .trim();
  return capitalizeFirst(description);
}

function dateFrom(draft: CaptureDraft, currentMonthKey: string) {
  return String(draft.fields.date || `${currentMonthKey}-01`);
}

const isRealDate = (date: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getMonth() === month - 1 && parsed.getDate() === day;
};

function monthFrom(draft: CaptureDraft, currentMonthKey: string) {
  const monthKey = dateFrom(draft, currentMonthKey).slice(0, 7);
  return /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : currentMonthKey;
}

function addMonths(monthKey: string, months: number) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function installmentStartMonthFrom(draft: CaptureDraft, context: CaptureExecutionContext) {
  const purchaseMonth = monthFrom(draft, context.currentMonthKey);
  const purchaseDay = Number(draft.fields.day || 0);
  const cardId = String(draft.fields.card || '');
  const card = context.cards?.find((item) => item.id === cardId);
  const dueDay = Number(card?.dueDay || 0);
  const explicitClosingDay = Number(card?.closingDay || 0);
  const inferredClosingDay = explicitClosingDay || (dueDay > 6 ? dueDay - 6 : 0);

  if (!purchaseDay || !inferredClosingDay) return purchaseMonth;

  // Compra no próprio dia do fechamento ainda entra no ciclo atual (como em cardCycle).
  return purchaseDay > inferredClosingDay ? addMonths(purchaseMonth, 1) : purchaseMonth;
}

export function installmentValueFrom(draft: CaptureDraft) {
  const amount = amountFrom(draft);
  const totalInstallments = Number(draft.fields.totalInstallments || 1);

  if (draft.fields.amountRole === 'installmentValue') return amount;
  if (draft.fields.amountRole === 'totalAmount') return amount / totalInstallments;
  return amount / totalInstallments;
}

function assertExecutable(draft: CaptureDraft): CaptureExecutionResult | null {
  if (draft.intent === 'unknown') {
    return { executed: false, reason: 'unknown-intent' };
  }
  if (draft.missingFields.length > 0) {
    return { executed: false, reason: `missing:${draft.missingFields.join(',')}` };
  }
  // Última barreira: nunca gravar 2026-02-31 (vindo de um cupom ou de uma edição).
  if (
    (draft.intent === 'variableExpense' || draft.intent === 'installment') &&
    draft.fields.date &&
    !isRealDate(String(draft.fields.date))
  ) {
    return { executed: false, reason: 'missing:day' };
  }
  return null;
}

export async function executeCaptureDraft(
  draft: CaptureDraft,
  context: CaptureExecutionContext,
  actions: CaptureExecutorActions
): Promise<CaptureExecutionResult> {
  const blocked = assertExecutable(draft);
  if (blocked) return blocked;

  const amount = amountFrom(draft);
  const description = descriptionFrom(draft);
  const date = dateFrom(draft, context.currentMonthKey);

  // Cartão só acompanha a forma "cartão": Pix/débito/boleto nunca levam um cartão escondido.
  const paymentMethod = String(
    draft.fields.paymentMethod || defaultPaymentMethod(draft.intent, draft.fields)
  );
  const card = paymentMethod === 'cartao' ? draft.fields.card || null : null;

  if (draft.intent === 'variableExpense') {
    await actions.addVariableExpense({
      name: description,
      amount,
      date,
      monthKey: date.slice(0, 7),
      category: draft.fields.category || 'outro',
      paymentMethod,
      card,
      paid: card ? false : true,
      notes: draft.fields.notes || '',
    });
    return { executed: true };
  }

  if (draft.intent === 'fixedExpense') {
    await actions.addFixedExpense({
      name: description,
      amount,
      dueDay: Number(draft.fields.day),
      startMonth: context.currentMonthKey,
      paymentMethod,
      card,
      category: draft.fields.category || 'outro',
      notes: draft.fields.notes || '',
    });
    return { executed: true };
  }

  if (draft.intent === 'installment') {
    const totalInstallments = Number(draft.fields.totalInstallments || 1);
    await actions.addInstallment({
      name: description,
      totalInstallments,
      currentInstallment: Number(draft.fields.currentInstallment || 1),
      installmentValue: installmentValueFrom(draft),
      card: draft.fields.card,
      category: draft.fields.category || 'outro',
      startMonth: installmentStartMonthFrom(draft, context),
    });
    return { executed: true };
  }

  if (draft.intent === 'revenue') {
    await actions.addRevenue({
      name: description,
      baseAmount: amount,
      active: true,
      startMonth: context.currentMonthKey,
      paymentDay: draft.fields.day || null,
      recurring: draft.fields.recurring === true,
      endMonth: null,
      notes: '',
    });
    return { executed: true };
  }

  if (draft.intent === 'cardBill' && draft.fields.card) {
    await actions.setMonthCardBill(String(draft.fields.card), amount);
    return { executed: true };
  }

  if (draft.intent === 'markAsPaid' && draft.fields.paymentTarget) {
    const targetId = String(draft.fields.paymentTarget);
    // "Usar este valor só neste mês" num item que já existe (DADOS-02).
    const monthAmount = Number(draft.fields.monthAmount || 0);
    if (monthAmount > 0 && draft.fields.paymentTargetType === 'revenue') {
      await actions.setRevenueMonthAmount?.(targetId, monthAmount);
    }
    if (monthAmount > 0 && draft.fields.paymentTargetType === 'fixedExpense') {
      await actions.setFixedExpenseMonthAmount?.(targetId, monthAmount);
    }
    if (draft.fields.paymentTargetType === 'fixedExpense') {
      await actions.setFixedExpensePaid(targetId, true);
      return { executed: true };
    }
    if (draft.fields.paymentTargetType === 'installment') {
      await actions.setInstallmentPaid(targetId, true);
      return { executed: true };
    }
    if (draft.fields.paymentTargetType === 'cardBill') {
      await actions.setCardBillPaid(targetId, true);
      return { executed: true };
    }
    if (draft.fields.paymentTargetType === 'revenue') {
      await actions.setRevenueReceived(targetId, true);
      return { executed: true };
    }
  }

  // Só o cartão nomeado (sem outro item): marca a fatura a pagar dele.
  if (draft.intent === 'markAsPaid' && draft.fields.card) {
    await actions.setCardBillPaid(String(draft.fields.card), true);
    return { executed: true };
  }

  return { executed: false, reason: 'unsupported-draft' };
}
