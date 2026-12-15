import type { MonthViewFixedExpense } from '../../../shared/domain/types';
import { daysInMonth, effectiveDay } from '../../../shared/lib/dates';
import { normalizeCardName } from '../../../shared/lib/i18n';
import type { CardCycleBill } from '../../../shared/selectors/cardCycle';
import { getExpenseCard } from '../../../shared/selectors/summarySelectors';
import type { CardProjection } from '../../../shared/state/selectors';

/** Uma linha de "Próximos vencimentos": conta fixa fora do cartão ou fatura de cartão. */
export interface UpcomingItem {
  key: string;
  kind: 'fixed' | 'bill';
  /** Id da fixa ou do cartão (o que a linha abre). */
  targetId: string;
  name: string;
  /** Data do vencimento (`YYYY-MM-DD`). */
  date: string;
  amount: number;
  late: boolean;
}

const pad = (value: number) => String(value).padStart(2, '0');

const PENDING = new Set(['open', 'closed', 'late']);

/**
 * TELAS-01 (com DADOS-26): o que vence ou venceu e ainda não foi pago, por data.
 * - fixas fora do cartão (as do cartão já vêm na fatura) não pagas: no mês corrente, as
 *   atrasadas e as que ainda vão vencer; nos outros meses, todas as não pagas;
 * - faturas: as anteriores ainda não pagas (vencidas ou fechadas) e a do ciclo mostrado
 *   quando ela vence dentro do mês visto (ou já venceu).
 * Parcelas não entram: estão sempre na fatura de um cartão.
 */
export function selectUpcoming(
  fixed: readonly MonthViewFixedExpense[],
  projections: readonly CardProjection[],
  monthKey: string,
  today: string
): UpcomingItem[] {
  const current = monthKey === today.slice(0, 7);
  const items: UpcomingItem[] = [];

  fixed.forEach((item) => {
    if (item.paid || getExpenseCard(item)) return;
    const day = effectiveDay(item.dueDay, monthKey) ?? daysInMonth(monthKey);
    const date = `${monthKey}-${pad(day)}`;
    items.push({
      key: `fixed-${item.id}`,
      kind: 'fixed',
      targetId: item.id,
      name: item.name,
      date,
      amount: Number(item.amount || 0),
      late: current && date < today,
    });
  });

  const monthEnd = `${monthKey}-${pad(daysInMonth(monthKey))}`;
  projections.forEach(({ card, cycle, bill, status, earlier }) => {
    const name = normalizeCardName(card.name);
    const add = (entry: CardCycleBill) => {
      const due = entry.cycle.dueDate;
      if (!due || !PENDING.has(entry.status.state) || entry.status.remaining <= 0) return;
      items.push({
        key: `bill-${card.id}-${entry.cycle.end}`,
        kind: 'bill',
        targetId: card.id,
        name,
        date: due,
        amount: entry.status.remaining,
        late: due < today,
      });
    };
    earlier.forEach(add);
    if (cycle.dueDate && cycle.dueDate <= monthEnd) add({ cycle, bill, status });
  });

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
