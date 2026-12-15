import { OVERRIDE_TYPES } from '../domain/constants';
import type {
  CardBillItem,
  FixedExpense,
  Installment,
  MonthOverride,
  VariableExpense,
} from '../domain/types';
import { addMonths, daysInMonth, parseMonthKey } from '../lib/dates';
import { buildMonthView } from './buildMonth';
import { getExpenseCard } from './summarySelectors';

/**
 * Ciclo aberto e fatura projetada por cartão (spec, "Fatura projetada"). Funções puras
 * sobre datas locais `YYYY-MM-DD`. Fica em `shared/` porque Hoje e Cartões usam.
 *
 * A projeção "no mesmo ritmo" fica para depois: a fatura mostra só o que já foi
 * lançado no ciclo.
 */
export interface OpenCycle {
  /** Primeiro dia do ciclo (dia seguinte ao fechamento anterior). */
  start: string;
  /** Último dia do ciclo (dia do fechamento). */
  end: string;
  /** Data do fechamento; `null` quando o cartão não tem `closingDay`. */
  closingDate: string | null;
  /** Próximo vencimento depois do fechamento; `null` sem `dueDay`. */
  dueDate: string | null;
  /** Sem `closingDay`: ciclo = mês-calendário, e a UI deve pedir o fechamento. */
  needsClosingDay: boolean;
}

export interface CardBillItemLine {
  id: string;
  name: string;
  amount: number;
  kind: 'variable' | 'fixed' | 'installment';
  date: string | null;
}

export interface ProjectedCardBill {
  /** Soma do lançado no ciclo. */
  launched: number;
  items: CardBillItemLine[];
  /**
   * Valor manual da fatura (override do mês do fechamento), se houver. Só a parte acima
   * do lançado entra na margem (`selectCardBillGaps`).
   */
  manual: number | null;
}

export interface CardBillData {
  fixedExpenses: FixedExpense[];
  variableExpenses: VariableExpense[];
  installments: Installment[];
  monthOverrides: MonthOverride[];
}

const pad = (value: number) => String(value).padStart(2, '0');
const dayIn = (monthKey: string, day: number) =>
  `${monthKey}-${pad(Math.min(day, daysInMonth(monthKey)))}`;

function nextDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(year, month - 1, day + 1);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
}

const validDay = (value: unknown): number | null => {
  const day = Number(value);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
};

/** Primeira ocorrência do dia `dueDay` depois de `after` (estritamente). */
function dueAfter(after: string, dueDay: number): string {
  const month = after.slice(0, 7);
  const sameMonth = dayIn(month, dueDay);
  return sameMonth > after ? sameMonth : dayIn(addMonths(month, 1), dueDay);
}

/**
 * Ciclo aberto do cartão em `today`. Com fechamento `c`: termina no dia `min(c, D)`
 * deste mês se hoje ainda não passou dele; senão, no do mês seguinte.
 */
export function selectOpenCycle(card: CardBillItem, today: string): OpenCycle {
  const month = today.slice(0, 7);
  const closingDay = validDay(card.closingDay);
  const dueDay = validDay(card.dueDay);

  if (closingDay === null) {
    const end = dayIn(month, 31);
    return {
      start: `${month}-01`,
      end,
      closingDate: null,
      dueDate: dueDay === null ? null : dueAfter(end, dueDay),
      needsClosingDay: true,
    };
  }

  const thisClosing = dayIn(month, closingDay);
  const end = today <= thisClosing ? thisClosing : dayIn(addMonths(month, 1), closingDay);
  const previousClosing = dayIn(addMonths(end.slice(0, 7), -1), closingDay);
  return {
    start: nextDay(previousClosing),
    end,
    closingDate: end,
    dueDate: dueDay === null ? null : dueAfter(end, dueDay),
    needsClosingDay: false,
  };
}

/** Ciclo que fecha dentro do mês `monthKey` (para meses que não são o corrente). */
export function selectCycleForMonth(card: CardBillItem, monthKey: string): OpenCycle {
  return selectOpenCycle(card, `${monthKey}-01`);
}

/**
 * Ciclo que a tela mostra para o cartão: o aberto hoje, no mês corrente; nos outros
 * meses, o que fecha dentro do mês visualizado.
 */
export function selectCardCycle(card: CardBillItem, viewMonth: string, today: string): OpenCycle {
  return viewMonth === today.slice(0, 7)
    ? selectOpenCycle(card, today)
    : selectCycleForMonth(card, viewMonth);
}

/**
 * Fatura que fechou no mês corrente antes de hoje (fechamento dia 3, visto em 14/12: o
 * ciclo de 04/11 a 03/12, que vence em 10/12). O mês corrente mostra o ciclo aberto, e o
 * mês seguinte mostra o mesmo ciclo aberto, então sem isto essa fatura não aparecia em
 * mês nenhum. `null` fora do mês corrente, sem fechamento ou se ele ainda não passou.
 */
export function selectClosedCycle(
  card: CardBillItem,
  viewMonth: string,
  today: string
): OpenCycle | null {
  if (viewMonth !== today.slice(0, 7)) return null;
  const open = selectOpenCycle(card, today);
  if (open.needsClosingDay || open.end.slice(0, 7) === viewMonth) return null;
  const closingDay = validDay(card.closingDay) as number;
  const end = dayIn(viewMonth, closingDay);
  const previousClosing = dayIn(addMonths(viewMonth, -1), closingDay);
  const dueDay = validDay(card.dueDay);
  return {
    start: nextDay(previousClosing),
    end,
    closingDate: end,
    dueDate: dueDay === null ? null : dueAfter(end, dueDay),
    needsClosingDay: false,
  };
}

/**
 * A fatura a pagar agora: a que já fechou no mês (se houver); senão, a do ciclo mostrado.
 * É a que "fatura nubank paga" marca na captura.
 */
export function selectPayableCycle(card: CardBillItem, viewMonth: string, today: string) {
  return selectClosedCycle(card, viewMonth, today) ?? selectCardCycle(card, viewMonth, today);
}

/** Fatura do ciclo marcada como paga (o pagamento vive no mês do fechamento). */
export function isCardBillPaid(
  overrides: MonthOverride[],
  cardId: string,
  cycle: OpenCycle
): boolean {
  const month = cycleBillMonth(cycle);
  return overrides.some(
    (override) =>
      !override.deletedAt &&
      override.type === OVERRIDE_TYPES.CARD_BILL_PAYMENT &&
      override.itemId === cardId &&
      override.monthKey === month &&
      override.paid === true
  );
}

/**
 * Mês em que fica o valor manual da fatura do ciclo: o do fechamento. Pode não ser o
 * mês visualizado (fechamento dia 2 visto em 14/12 grava em janeiro).
 */
export const cycleBillMonth = (cycle: OpenCycle) => cycle.end.slice(0, 7);

const inRange = (date: string, cycle: OpenCycle) => date >= cycle.start && date <= cycle.end;

/**
 * Fatura projetada: variáveis do cartão no ciclo + fixas do cartão cujo vencimento cai
 * no ciclo + parcelas do cartão no mês do fechamento.
 */
export function projectCardBill(
  card: CardBillItem,
  cycle: OpenCycle,
  data: CardBillData
): ProjectedCardBill {
  const isCard = (key: string | null | undefined) => !!key && key === card.id;
  const items: CardBillItemLine[] = [];

  data.variableExpenses.forEach((item) => {
    if (item.deletedAt) return;
    if (!isCard(getExpenseCard(item)) || !inRange(item.date, cycle)) return;
    items.push({
      id: item.id,
      name: item.name,
      amount: Number(item.amount || 0),
      kind: 'variable',
      date: item.date,
    });
  });

  const months = Array.from(new Set([cycle.start.slice(0, 7), cycle.end.slice(0, 7)]));
  months.forEach((monthKey) => {
    const view = buildMonthView(
      { ...data, revenues: [], variableExpenses: [] },
      parseMonthKey(monthKey)
    );
    view.fixedExpenses.forEach((item) => {
      const dueDay = validDay(item.dueDay);
      if (!isCard(getExpenseCard(item)) || dueDay === null) return;
      const date = dayIn(monthKey, dueDay);
      if (!inRange(date, cycle)) return;
      items.push({
        id: item.id,
        name: item.name,
        amount: Number(item.amount || 0),
        kind: 'fixed',
        date,
      });
    });
    if (monthKey !== cycle.end.slice(0, 7)) return;
    view.installments.forEach((item) => {
      if (!isCard(item.card)) return;
      items.push({
        id: item.id,
        name: item.name,
        amount: Number(item.installmentValue || 0),
        kind: 'installment',
        date: null,
      });
    });
  });

  const launchedCents = items.reduce((total, item) => total + Math.round(item.amount * 100), 0);
  const manualOverride = data.monthOverrides.find(
    (override) =>
      !override.deletedAt &&
      override.type === OVERRIDE_TYPES.CARD_BILL_AMOUNT &&
      override.itemId === card.id &&
      override.monthKey === cycleBillMonth(cycle)
  );

  return {
    launched: launchedCents / 100,
    items,
    manual: manualOverride?.amount ?? null,
  };
}

export interface CardBillGap {
  cardId: string;
  name: string;
  /** Valor informado da fatura que fecha no mês. */
  informed: number;
  /** O que está lançado no app para o mesmo ciclo. */
  launched: number;
  /** `informed − launched`: gasto real que não foi lançado aqui. */
  gap: number;
}

/**
 * Faturas informadas maiores que o lançado, no ciclo que fecha em `monthKey`. A diferença
 * é gasto que já aconteceu e não está lançado no app: entra na margem do mês do
 * fechamento como gasto já feito. O lançado é subtraído inteiro, então nada é contado
 * duas vezes (variáveis, fixas e parcelas do cartão já estão na conta).
 */
export function selectCardBillGaps(
  cards: CardBillItem[],
  data: CardBillData,
  monthKey: string
): CardBillGap[] {
  const gaps: CardBillGap[] = [];
  cards.forEach((card) => {
    const cycle = selectCycleForMonth(card, monthKey);
    if (cycleBillMonth(cycle) !== monthKey) return;
    const bill = projectCardBill(card, cycle, data);
    if (bill.manual === null) return;
    const gapCents = Math.round(bill.manual * 100) - Math.round(bill.launched * 100);
    if (gapCents <= 0) return;
    gaps.push({
      cardId: card.id,
      name: card.name,
      informed: bill.manual,
      launched: bill.launched,
      gap: gapCents / 100,
    });
  });
  return gaps;
}
