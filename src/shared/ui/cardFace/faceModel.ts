import { formatBRL } from '../../lib/format/currency';
import { getDateFormat } from '../../lib/format/intl';
import type {
  BillStatus,
  CardCycleBill,
  OpenCycle,
  ProjectedCardBill,
} from '../../selectors/cardCycle';
import { t } from './i18n';
import { fromCents, sumMoney, toCents } from '../../lib/money';

export const dayDiff = (from: string, to: string) => {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
};

/** "dia 25" no mês visto; "5/jan" fora dele. */
export function shortDate(date: string, viewMonth: string): string {
  const day = Number(date.slice(8, 10));
  if (date.slice(0, 7) === viewMonth) return t('face.day', { day });
  const [year, month] = date.split('-').map(Number);
  const name = getDateFormat({ month: 'short' })
    .format(new Date(year, month - 1, 1))
    .replace('.', '');
  return t('face.dayMonth', { day, month: name });
}

export type FaceTone = 'late' | 'soon' | 'calm' | 'paid';

export interface FaceModel {
  /** Qual fatura a face mostra: uma anterior ainda não paga, ou a do ciclo mostrado. */
  which: 'earlier' | 'shown';
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  billStatus: BillStatus;
  label: string;
  value: number;
  /** Lançado abaixo do informado: a barra e o "lançados aqui". */
  launchedShare: number | null;
  /** Aviso de uma linha no rodapé (lançado acima do informado, compra depois do pagamento). */
  note: string | null;
  status: string;
  tone: FaceTone;
  /** Data de vencimento usada para ordenar (a mais urgente primeiro). */
  sortDate: string;
  dates: string;
  /** Quantas faturas anteriores ainda pedem atenção (fechadas ou vencidas, não pagas). */
  pendingEarlier: number;
  /** Quanto falta pagar neste cartão (faturas anteriores + a mostrada). */
  toPay: number;
}

export interface FaceInput {
  card?: { createdOn?: string };
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  status: BillStatus;
  earlier: CardCycleBill[];
  today: string;
  viewMonth: string;
}

function datesLine(cycle: OpenCycle, today: string, viewMonth: string): string {
  const parts: string[] = [];
  if (cycle.closingDate) {
    const closedAlready = cycle.closingDate < today;
    parts.push(
      t(closedAlready ? 'face.closedOn' : 'face.closes', {
        date: shortDate(cycle.closingDate, viewMonth),
      })
    );
  }
  if (cycle.dueDate) {
    parts.push(
      t(cycle.dueDate < today ? 'face.dueWas' : 'face.due', {
        date: shortDate(cycle.dueDate, viewMonth),
      })
    );
  }
  return parts.join(' · ');
}

const monthLabel = (monthKey: string) => {
  const [year, month] = monthKey.split('-').map(Number);
  return getDateFormat({ month: 'long' }).format(new Date(year, month - 1, 1));
};

/** "Fatura aberta" só quando o ciclo está aberto (DADOS-25). */
export function billLabel(cycle: OpenCycle, status: BillStatus): string {
  if (cycle.needsClosingDay)
    return t('face.monthBill', { month: monthLabel(cycle.start.slice(0, 7)) });
  if (status.state === 'open') return t('face.open');
  if (status.state === 'paid') return t('face.paidBill');
  return t('face.closedBill');
}

/** Selo de prazo da fatura e a cor dele. */
export function billStatusText(
  cycle: OpenCycle,
  status: BillStatus,
  today: string
): { text: string; tone: FaceTone } {
  switch (status.state) {
    case 'paid':
      return { text: t('status.paid'), tone: 'paid' };
    case 'beforeCard':
      return { text: t('status.beforeCard'), tone: 'calm' };
    case 'empty':
      return { text: t('status.empty'), tone: 'calm' };
    case 'open': {
      if (cycle.needsClosingDay) return { text: t('status.noClosing'), tone: 'calm' };
      const days = cycle.closingDate ? dayDiff(today, cycle.closingDate) : 0;
      if (days <= 0) return { text: t('status.closesToday'), tone: 'soon' };
      if (days === 1) return { text: t('status.closesTomorrow'), tone: 'soon' };
      return { text: t('status.closesIn', { days }), tone: 'calm' };
    }
    default: {
      const due = cycle.dueDate;
      if (!due) return { text: t('status.closed'), tone: 'calm' };
      const days = dayDiff(today, due);
      if (days < 0) {
        return {
          text: days === -1 ? t('status.lateOne') : t('status.late', { days: -days }),
          tone: 'late',
        };
      }
      if (days === 0) return { text: t('status.dueToday'), tone: 'soon' };
      if (days === 1) return { text: t('status.dueTomorrow'), tone: 'soon' };
      return { text: t('status.dueIn', { days }), tone: 'calm' };
    }
  }
}

/** Valor que a face mostra: o que falta pagar; paga, o total. */
export const billShownValue = (status: BillStatus) =>
  status.state === 'paid' ? status.total : status.remaining || status.total;

/** Aviso do rodapé: compra depois do pagamento e lançado acima do informado. */
export function billNote(status: BillStatus): string | null {
  if (status.state !== 'paid' && status.paidAmount !== null && status.afterPayment > 0) {
    return t('face.afterPayment', {
      paid: formatBRL(status.paidAmount),
      after: formatBRL(status.afterPayment),
    });
  }
  if (status.launchedAboveInformed > 0) {
    return t('face.aboveInformed', { amount: formatBRL(status.launchedAboveInformed) });
  }
  return null;
}

const SETTLED = new Set(['paid', 'beforeCard', 'empty']);

/**
 * O que a face do cartão mostra: a fatura mais urgente (uma anterior ainda não paga,
 * senão a do ciclo mostrado) e o selo de prazo.
 */
export function faceModel({
  cycle,
  bill,
  status,
  earlier,
  today,
  viewMonth,
}: FaceInput): FaceModel {
  const pending = earlier.filter(
    (item) => item.status.state === 'closed' || item.status.state === 'late'
  );
  const shown = pending[0] ?? { cycle, bill, status };
  const many = pending.length > 1;
  const pendingSum = sumMoney(pending.map((item) => item.status.remaining));
  const value = many ? pendingSum : billShownValue(shown.status);
  const label = many
    ? t('face.closedMany', { count: pending.length })
    : billLabel(shown.cycle, shown.status);
  const badge = billStatusText(shown.cycle, shown.status, today);

  const manual = shown.bill.manual;
  const launchedShare =
    !many && manual !== null && manual - shown.bill.launched > 0.005 && manual > 0
      ? shown.bill.launched / manual
      : null;
  const shownToPay = SETTLED.has(status.state) ? 0 : toCents(status.remaining);

  return {
    which: pending.length > 0 ? 'earlier' : 'shown',
    cycle: shown.cycle,
    bill: shown.bill,
    billStatus: shown.status,
    label,
    value,
    launchedShare,
    // Várias faturas somadas: o rodapé diz quantas (no computador o rótulo fica escondido).
    note: many ? t('face.oldest', { count: pending.length }) : billNote(shown.status),
    status: badge.text,
    tone: badge.tone,
    sortDate: SETTLED.has(shown.status.state)
      ? '9999-12-31'
      : (shown.cycle.dueDate ?? shown.cycle.end),
    dates: datesLine(shown.cycle, today, viewMonth),
    pendingEarlier: pending.length,
    toPay: fromCents(toCents(pendingSum) + shownToPay),
  };
}
