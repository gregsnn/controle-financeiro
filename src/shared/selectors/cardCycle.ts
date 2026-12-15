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

/** Pagamento gravado da fatura do ciclo: se foi marcada e, quando houver, quanto foi pago. */
export interface CardBillPaymentInfo {
  paid: boolean;
  /** Valor pago (DADOS-17). `null` em pagamentos antigos, sem valor: vale a fatura inteira. */
  amount: number | null;
}

export function cardBillPayment(
  overrides: MonthOverride[],
  cardId: string,
  cycle: OpenCycle
): CardBillPaymentInfo {
  const month = cycleBillMonth(cycle);
  const found = overrides.find(
    (override) =>
      !override.deletedAt &&
      override.type === OVERRIDE_TYPES.CARD_BILL_PAYMENT &&
      override.itemId === cardId &&
      override.monthKey === month &&
      override.paid === true
  );
  if (!found) return { paid: false, amount: null };
  const amount = Number(found.amount);
  return {
    paid: true,
    amount: Number.isFinite(amount) && found.amount !== undefined ? amount : null,
  };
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

/** Valor da fatura: o maior entre o informado e o lançado (DADOS-30). */
export function billTotal(bill: Pick<ProjectedCardBill, 'launched' | 'manual'>): number {
  return Math.max(bill.manual ?? 0, bill.launched);
}

/**
 * Situação da fatura de um ciclo, em relação a hoje (DADOS-25):
 * - `open`: o ciclo ainda não fechou;
 * - `closed`: fechou e ainda não venceu (ou o vencimento não é conhecido);
 * - `late`: venceu e não foi paga;
 * - `paid`: paga (inteira; o que entrou depois do pagamento reabre);
 * - `beforeCard`: venceu antes do cadastro do cartão, então já foi paga no banco;
 * - `empty`: fechou sem nada a pagar.
 */
export type BillState = 'open' | 'closed' | 'late' | 'paid' | 'beforeCard' | 'empty';

export interface BillStatus {
  state: BillState;
  /** `billTotal`: o maior entre o informado e o lançado. */
  total: number;
  /** Valor gravado no pagamento; `null` sem pagamento ou pagamento antigo sem valor. */
  paidAmount: number | null;
  /** Lançado depois do pagamento (compra no ciclo depois de pagar a fatura aberta). */
  afterPayment: number;
  /** O que falta pagar desta fatura. */
  remaining: number;
  /** Lançado acima do informado (o informado ficou para trás). */
  launchedAboveInformed: number;
}

const toCents = (value: number) => Math.round(value * 100);

/** O ciclo já fechou em `today`? Sem fechamento, o ciclo é o mês-calendário. */
export const cycleHasClosed = (cycle: OpenCycle, today: string) =>
  (cycle.closingDate ?? cycle.end) < today;

export function billStatus(
  card: CardBillItem,
  cycle: OpenCycle,
  bill: ProjectedCardBill,
  overrides: MonthOverride[],
  today: string
): BillStatus {
  const total = billTotal(bill);
  const payment = cardBillPayment(overrides, card.id, cycle);
  const afterCents =
    payment.paid && payment.amount !== null
      ? Math.max(0, toCents(total) - toCents(payment.amount))
      : 0;
  const aboveCents =
    bill.manual !== null ? Math.max(0, toCents(bill.launched) - toCents(bill.manual)) : 0;
  const base = {
    total,
    paidAmount: payment.paid ? payment.amount : null,
    afterPayment: afterCents / 100,
    launchedAboveInformed: aboveCents / 100,
  };
  if (payment.paid && afterCents === 0) return { ...base, state: 'paid', remaining: 0 };
  const remaining = payment.paid ? afterCents / 100 : total;
  const due = cycle.dueDate ?? cycle.end;
  if (card.createdOn && due < card.createdOn) {
    return { ...base, state: 'beforeCard', remaining: 0 };
  }
  if (!cycleHasClosed(cycle, today)) return { ...base, state: 'open', remaining };
  if (toCents(remaining) === 0) return { ...base, state: 'empty', remaining: 0 };
  const late = cycle.dueDate !== null && cycle.dueDate < today;
  return { ...base, state: late ? 'late' : 'closed', remaining };
}

/** Ciclo anterior a `cycle` (o que fechou no fechamento anterior). */
export function previousCycle(card: CardBillItem, cycle: OpenCycle): OpenCycle {
  return selectCycleForMonth(card, addMonths(cycle.end.slice(0, 7), -1));
}

export interface CardCycleBill {
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  status: BillStatus;
}

/** Até quantos ciclos para trás uma fatura não paga continua aparecendo. */
export const EARLIER_LOOKBACK = 12;

/**
 * Faturas de ciclos anteriores ao aberto hoje que ainda pedem atenção (DADOS-19): fechadas
 * ou vencidas e não pagas continuam aparecendo nos meses seguintes, até serem pagas. A que
 * fechou neste mês aparece mesmo paga, para dar para desmarcar.
 *
 * Até onde olhar: desde o cadastro do cartão (`createdOn`, no máximo 12 ciclos). Cartões
 * antigos, sem data de cadastro, olham até as faturas que venceram no mês anterior, para
 * não cobrar um histórico que nunca foi marcado no app. Mais antiga primeiro.
 */
export function selectEarlierBills(
  card: CardBillItem,
  data: CardBillData,
  today: string
): CardCycleBill[] {
  const month = today.slice(0, 7);
  const windowStart = card.createdOn ?? `${addMonths(month, -1)}-01`;
  const found: CardCycleBill[] = [];
  let cycle = previousCycle(card, selectOpenCycle(card, today));
  for (let index = 0; index < EARLIER_LOOKBACK; index += 1) {
    if ((cycle.dueDate ?? cycle.end) < windowStart) break;
    const bill = projectCardBill(card, cycle, data);
    const status = billStatus(card, cycle, bill, data.monthOverrides, today);
    const pending = status.state === 'closed' || status.state === 'late';
    const closedThisMonth = index === 0 && cycle.end.slice(0, 7) === month;
    if (pending || (closedThisMonth && status.state === 'paid')) {
      found.push({ cycle, bill, status });
    }
    cycle = previousCycle(card, cycle);
  }
  return found.reverse();
}

/**
 * A fatura a pagar agora ("paguei nubank"): no mês corrente, a anterior mais antiga ainda
 * não paga; senão, a do ciclo mostrado (que pode estar aberta: quem chama confirma).
 */
export function selectPayableBill(
  card: CardBillItem,
  data: CardBillData,
  viewMonth: string,
  today: string
): CardCycleBill {
  if (viewMonth === today.slice(0, 7)) {
    const pending = selectEarlierBills(card, data, today).find(
      (item) => item.status.state === 'closed' || item.status.state === 'late'
    );
    if (pending) return pending;
  }
  const cycle = selectCardCycle(card, viewMonth, today);
  const bill = projectCardBill(card, cycle, data);
  return { cycle, bill, status: billStatus(card, cycle, bill, data.monthOverrides, today) };
}

/**
 * Mês da última fatura já fechada do cartão em `today` (o fechamento já passou). Parcelas
 * até esse mês estão numa fatura fechada e não podem sair dela (DADOS-16).
 */
export function lastClosedBillMonth(card: CardBillItem, today: string): string {
  return cycleBillMonth(previousCycle(card, selectOpenCycle(card, today)));
}
