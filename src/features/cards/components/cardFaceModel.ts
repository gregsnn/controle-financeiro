import { getDateFormat } from '../../../shared/lib/format/intl';
import type { OpenCycle, ProjectedCardBill } from '../../../shared/selectors/cardCycle';
import { t } from '../i18n';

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
  /** Qual fatura a face mostra: a fechada ainda não paga, ou a do ciclo aberto. */
  which: 'closed' | 'open';
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  label: string;
  value: number;
  /** Lançado abaixo do informado: a barra e o "lançados aqui". */
  launchedShare: number | null;
  status: string;
  tone: FaceTone;
  /** Data de vencimento usada para ordenar (a mais urgente primeiro). */
  sortDate: string;
  dates: string;
}

interface FaceInput {
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  closed: { cycle: OpenCycle; bill: ProjectedCardBill } | null;
  paid: boolean;
  closedPaid: boolean;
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

/** O que a face do cartão mostra: a fatura mais urgente e o selo de prazo. */
export function faceModel({
  cycle,
  bill,
  closed,
  paid,
  closedPaid,
  today,
  viewMonth,
}: FaceInput): FaceModel {
  const showClosed = closed !== null && !closedPaid;
  const shown = showClosed ? closed : { cycle, bill };
  const shownPaid = showClosed ? false : paid;
  const value = shown.bill.manual ?? shown.bill.launched;
  const label = showClosed
    ? t('face.closedBill')
    : shown.bill.manual !== null
      ? t('face.informed')
      : t('face.open');

  let status: string;
  let tone: FaceTone = 'calm';
  const due = shown.cycle.dueDate;
  if (shownPaid) {
    status = t('status.paid');
    tone = 'paid';
  } else if (shown.cycle.needsClosingDay) {
    status = t('status.noClosing');
  } else if (showClosed || (shown.cycle.closingDate && shown.cycle.closingDate < today)) {
    const days = due ? dayDiff(today, due) : null;
    if (days === null) status = t('face.closedBill');
    else if (days < 0) {
      status = days === -1 ? t('status.lateOne') : t('status.late', { days: -days });
      tone = 'late';
    } else if (days === 0) {
      status = t('status.dueToday');
      tone = 'soon';
    } else if (days === 1) {
      status = t('status.dueTomorrow');
      tone = 'soon';
    } else status = t('status.dueIn', { days });
  } else {
    const days = shown.cycle.closingDate ? dayDiff(today, shown.cycle.closingDate) : 0;
    if (days <= 0) {
      status = t('status.closesToday');
      tone = 'soon';
    } else if (days === 1) {
      status = t('status.closesTomorrow');
      tone = 'soon';
    } else status = t('status.closesIn', { days });
  }

  const manual = shown.bill.manual;
  const launchedShare =
    manual !== null && manual - shown.bill.launched > 0.005 && manual > 0
      ? shown.bill.launched / manual
      : null;

  return {
    which: showClosed ? 'closed' : 'open',
    cycle: shown.cycle,
    bill: shown.bill,
    label,
    value,
    launchedShare,
    status,
    tone,
    sortDate: shownPaid ? '9999-12-31' : (due ?? shown.cycle.end),
    dates: datesLine(shown.cycle, today, viewMonth),
  };
}
