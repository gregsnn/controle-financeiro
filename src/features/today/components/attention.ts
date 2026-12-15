import type { MonthViewFixedExpense, MonthViewRevenue } from '../../../shared/domain/types';
import { daysInMonth, effectiveDay } from '../../../shared/lib/dates';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardCycleBill } from '../../../shared/selectors/cardCycle';
import { getExpenseCard } from '../../../shared/selectors/summarySelectors';
import type { CardProjection } from '../../../shared/state/selectors';
import { dayDiff } from '../../../shared/ui/cardFace/faceModel';

/** Quantos dias à frente contam como "logo" (contas e faturas fechando). */
export const ATTENTION_DAYS = 7;

export type AttentionKind = 'bill' | 'closing' | 'setup' | 'fixed' | 'revenue';

/**
 * Uma linha de "Precisa de atenção" (TELAS-04). A ação da linha:
 * - `payBill`: "Paguei" na fatura fechada ou vencida;
 * - `payFixed` / `receive`: o círculo de pago / recebido;
 * - `open`: só abre o item (fatura ainda aberta, cartão sem fechamento, receita futura).
 */
export interface AttentionItem {
  key: string;
  kind: AttentionKind;
  action: 'payBill' | 'payFixed' | 'receive' | 'open';
  /** Id do cartão, da conta fixa ou da receita (o que a linha abre). */
  targetId: string;
  name: string;
  /** Data que ordena a linha (`YYYY-MM-DD`): vencimento, fechamento ou dia de receber. */
  date: string;
  amount: number | null;
  /** Dias até a data (negativo: atrasada). */
  days: number;
  late: boolean;
  /** Fatura: o ciclo, para marcar como paga. */
  bill?: CardCycleBill;
  /** Fatura: id do cartão para o selo com a cor do banco. */
  cardId?: string;
}

const pad = (value: number) => String(value).padStart(2, '0');
const PAYABLE = new Set(['closed', 'late']);

/**
 * O que pede ação, por ordem (TELAS-04, com TELAS-01 e DADOS-19):
 * faturas vencidas (inclusive de meses anteriores, até serem pagas) e fechadas a pagar;
 * contas atrasadas e as que vencem nos próximos 7 dias, só as pagas à parte (as do cartão
 * já estão na fatura); faturas que fecham nos próximos 7 dias; cartão sem fechamento; e
 * receitas a confirmar ou que caem nos próximos 7 dias.
 * Fora do mês corrente: tudo o que não foi pago no mês visto, sem receitas.
 */
export function selectAttention(
  fixed: readonly MonthViewFixedExpense[],
  revenues: readonly MonthViewRevenue[],
  projections: readonly CardProjection[],
  monthKey: string,
  today: string
): AttentionItem[] {
  const current = monthKey === today.slice(0, 7);
  const monthEnd = `${monthKey}-${pad(daysInMonth(monthKey))}`;
  const soon = (days: number) => !current || days <= ATTENTION_DAYS;
  const items: AttentionItem[] = [];

  projections.forEach(({ card, cycle, bill, status, earlier }) => {
    const name = normalizeCardName(card.name);
    const addBill = (entry: CardCycleBill) => {
      const due = entry.cycle.dueDate ?? entry.cycle.end;
      if (!PAYABLE.has(entry.status.state) || entry.status.remaining <= 0) return;
      const days = dayDiff(today, due);
      if (!soon(days)) return;
      items.push({
        key: `bill-${card.id}-${entry.cycle.end}`,
        kind: 'bill',
        action: 'payBill',
        targetId: card.id,
        cardId: card.id,
        name,
        date: due,
        amount: entry.status.remaining,
        days,
        late: due < today,
        bill: entry,
      });
    };
    earlier.forEach(addBill);
    addBill({ cycle, bill, status });

    if (cycle.needsClosingDay) {
      items.push({
        key: `setup-${card.id}`,
        kind: 'setup',
        action: 'open',
        targetId: card.id,
        cardId: card.id,
        name,
        date: today,
        amount: null,
        days: 0,
        late: false,
      });
      return;
    }
    if (status.state === 'open' && cycle.closingDate && cycle.closingDate <= monthEnd) {
      const days = dayDiff(today, cycle.closingDate);
      if (days >= 0 && days <= ATTENTION_DAYS && status.remaining > 0) {
        items.push({
          key: `closing-${card.id}`,
          kind: 'closing',
          action: 'open',
          targetId: card.id,
          cardId: card.id,
          name,
          date: cycle.closingDate,
          amount: status.remaining,
          days,
          late: false,
        });
      }
    }
  });

  fixed.forEach((item) => {
    if (item.paid || getExpenseCard(item)) return;
    const day = effectiveDay(item.dueDay, monthKey) ?? daysInMonth(monthKey);
    const date = `${monthKey}-${pad(day)}`;
    const days = dayDiff(today, date);
    if (!soon(days)) return;
    items.push({
      key: `fixed-${item.id}`,
      kind: 'fixed',
      action: 'payFixed',
      targetId: item.id,
      name: item.name,
      date,
      amount: Number(item.amount || 0),
      days,
      late: date < today,
    });
  });

  if (current) {
    revenues.forEach((item) => {
      if (item.received) return;
      const day = effectiveDay(item.paymentDay, monthKey) ?? 1;
      const date = `${monthKey}-${pad(day)}`;
      const days = dayDiff(today, date);
      if (!item.toConfirm && days > ATTENTION_DAYS) return;
      items.push({
        key: `revenue-${item.id}`,
        kind: 'revenue',
        action: item.toConfirm ? 'receive' : 'open',
        targetId: item.id,
        name: item.name,
        date,
        amount: Number(item.amount || 0),
        days,
        late: false,
      });
    });
  }

  // Atrasadas primeiro; depois por data; o aviso do cartão sem fechamento vai por último.
  const rank = (item: AttentionItem) => (item.late ? 0 : item.kind === 'setup' ? 2 : 1);
  return items.sort(
    (a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date) || a.name.localeCompare(b.name)
  );
}
