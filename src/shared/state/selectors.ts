import { getMonthRevenueAmounts } from '../domain/overrides/facade';
import type { MonthView } from '../domain/types';
import { enrichCardsWithColors } from '../lib/bankColors';
import { parseMonthKey } from '../lib/dates';
import { memoizeByRefs } from '../lib/memo';
import { buildMonthView } from '../selectors/buildMonth';
import {
  billStatus,
  projectCardBill,
  selectCardCycle,
  selectCardBillGaps,
  selectEarlierBills,
  selectPayableBill,
  type BillStatus,
  type CardBillGap,
  type CardCycleBill,
  type OpenCycle,
  type ProjectedCardBill,
} from '../selectors/cardCycle';
import { selectDailySpend } from '../selectors/dailySpend';
import { selectMonthMargin } from '../selectors/monthMargin';
import type { StoreState } from './financeStore';
import { sumMoney } from '../lib/money';

/** Seletores do store: todos devolvem a mesma referência enquanto a fatia não muda. */

export const selectStatus = (state: StoreState) => state.status;
export const selectViewMonth = (state: StoreState) => state.viewMonth;
export const selectSaveFailed = (state: StoreState) => state.saveFailed;
export const selectTheme = (state: StoreState) => state.data.settings.theme;
export const selectFixedExpenses = (state: StoreState) => state.data.fixedExpenses;
export const selectVariableExpenses = (state: StoreState) => state.data.variableExpenses;
export const selectInstallments = (state: StoreState) => state.data.installments;
export const selectRevenues = (state: StoreState) => state.data.revenues;
export const selectMonthOverrides = (state: StoreState) => state.data.monthOverrides;

const viewDate = memoizeByRefs((viewMonth: string) => parseMonthKey(viewMonth));
export const selectViewDate = (state: StoreState) => viewDate(state.viewMonth);

const enrichedCards = memoizeByRefs(enrichCardsWithColors<StoreState['data']['cards'][number]>);
/** Cartões como estão gravados (sem cor derivada): base para gravar alterações. */
export const selectStoredCards = (state: StoreState) => state.data.cards;

/** Cartões na ordem do usuário, com cor do banco quando não definida. */
export const selectCards = (state: StoreState) => enrichedCards(state.data.cards);

const monthView = memoizeByRefs(
  (
    fixedExpenses: StoreState['data']['fixedExpenses'],
    variableExpenses: StoreState['data']['variableExpenses'],
    installments: StoreState['data']['installments'],
    revenues: StoreState['data']['revenues'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string,
    today: string
  ): MonthView =>
    buildMonthView(
      { fixedExpenses, variableExpenses, installments, revenues, monthOverrides, today },
      parseMonthKey(viewMonth)
    )
);

export const selectMonthView = (state: StoreState): MonthView =>
  monthView(
    state.data.fixedExpenses,
    state.data.variableExpenses,
    state.data.installments,
    state.data.revenues,
    state.data.monthOverrides,
    state.viewMonth,
    state.today
  );

const monthRevenues = memoizeByRefs(
  (
    revenues: StoreState['data']['revenues'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string,
    today: string
  ) =>
    buildMonthView(
      { fixedExpenses: [], installments: [], revenues, monthOverrides, today },
      parseMonthKey(viewMonth)
    ).revenues
);

/** Receitas do mês: não depende de despesas, então editar uma despesa não a recalcula. */
export const selectMonthRevenues = (state: StoreState) =>
  monthRevenues(state.data.revenues, state.data.monthOverrides, state.viewMonth, state.today);

const monthFixedExpenses = memoizeByRefs(
  (
    fixedExpenses: StoreState['data']['fixedExpenses'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string
  ) =>
    buildMonthView(
      { fixedExpenses, installments: [], revenues: [], monthOverrides },
      parseMonthKey(viewMonth)
    ).fixedExpenses
);

export const selectMonthFixedExpenses = (state: StoreState) =>
  monthFixedExpenses(state.data.fixedExpenses, state.data.monthOverrides, state.viewMonth);

const monthVariableExpenses = memoizeByRefs(
  (variableExpenses: StoreState['data']['variableExpenses'], viewMonth: string) =>
    buildMonthView(
      { fixedExpenses: [], variableExpenses, installments: [], revenues: [], monthOverrides: [] },
      parseMonthKey(viewMonth)
    ).variableExpenses
);

export const selectMonthVariableExpenses = (state: StoreState) =>
  monthVariableExpenses(state.data.variableExpenses, state.viewMonth);

const monthInstallments = memoizeByRefs(
  (
    installments: StoreState['data']['installments'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string
  ) =>
    buildMonthView(
      { fixedExpenses: [], installments, revenues: [], monthOverrides },
      parseMonthKey(viewMonth)
    ).installments
);

export const selectMonthInstallments = (state: StoreState) =>
  monthInstallments(state.data.installments, state.data.monthOverrides, state.viewMonth);

const monthRevenueAmounts = memoizeByRefs(getMonthRevenueAmounts);
export const selectMonthRevenueAmounts = (state: StoreState) =>
  monthRevenueAmounts(state.data.monthOverrides, state.viewMonth);

export const selectToday = (state: StoreState) => state.today;

const billGaps = memoizeByRefs(
  (
    cards: StoreState['data']['cards'],
    fixedExpenses: StoreState['data']['fixedExpenses'],
    variableExpenses: StoreState['data']['variableExpenses'],
    installments: StoreState['data']['installments'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string
  ): CardBillGap[] =>
    selectCardBillGaps(
      cards,
      { fixedExpenses, variableExpenses, installments, monthOverrides },
      viewMonth
    )
);

/** Faturas informadas acima do lançado que fecham no mês visualizado. */
export const selectViewMonthBillGaps = (state: StoreState) =>
  billGaps(
    state.data.cards,
    state.data.fixedExpenses,
    state.data.variableExpenses,
    state.data.installments,
    state.data.monthOverrides,
    state.viewMonth
  );

const firstUse = memoizeByRefs((items: StoreState['data']['variableExpenses']) =>
  items.reduce<string | null>(
    (first, item) =>
      item.deletedAt || !item.date || (first !== null && item.date >= first) ? first : item.date,
    null
  )
);

/**
 * Data do primeiro gasto anotado (qualquer mês), ou `null` sem nenhum: o "início do uso"
 * do esperado no mês corrente (DADOS-33/41).
 */
export const selectFirstUse = (state: StoreState) => firstUse(state.data.variableExpenses);

const monthMargin = memoizeByRefs(
  (view: MonthView, viewMonth: string, today: string, gaps: CardBillGap[], first: string | null) =>
    selectMonthMargin({
      monthView: view,
      monthKey: viewMonth,
      today,
      billGap: sumMoney(gaps.map((item) => item.gap)),
      firstUse: first,
    })
);

/** Margem do mês visualizado (Hoje, impacto da captura e menu lateral). */
export const selectViewMonthMargin = (state: StoreState) =>
  monthMargin(
    selectMonthView(state),
    state.viewMonth,
    state.today,
    selectViewMonthBillGaps(state),
    selectFirstUse(state)
  );

const dailySpend = memoizeByRefs((view: MonthView, viewMonth: string) =>
  selectDailySpend(view, viewMonth)
);

/** Gasto variável por dia do mês visualizado (Mapa do mês e Lançamentos). */
export const selectViewMonthDailySpend = (state: StoreState) =>
  dailySpend(selectMonthView(state), state.viewMonth);

const cardProjections = memoizeByRefs(
  (
    cards: StoreState['data']['cards'],
    fixedExpenses: StoreState['data']['fixedExpenses'],
    variableExpenses: StoreState['data']['variableExpenses'],
    installments: StoreState['data']['installments'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string,
    today: string
  ): CardProjection[] =>
    cards.map((card) => {
      const data = { fixedExpenses, variableExpenses, installments, monthOverrides };
      const cycle = selectCardCycle(card, viewMonth, today);
      const bill = projectCardBill(card, cycle, data);
      return {
        card,
        cycle,
        bill,
        status: billStatus(card, cycle, bill, monthOverrides, today),
        // Faturas anteriores não pagas só aparecem no mês corrente (DADOS-19).
        earlier: viewMonth === today.slice(0, 7) ? selectEarlierBills(card, data, today) : [],
      };
    })
);

export interface CardProjection {
  card: StoreState['data']['cards'][number];
  /** Ciclo mostrado: o aberto hoje, no mês corrente; nos outros, o que fecha no mês visto. */
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  status: BillStatus;
  /**
   * Faturas de ciclos anteriores que ainda pedem atenção (fechadas ou vencidas e não
   * pagas; a que fechou neste mês, mesmo paga). Mais antiga primeiro; só no mês corrente.
   */
  earlier: CardCycleBill[];
}

/**
 * Fatura de cada cartão: no mês corrente, o ciclo aberto hoje; em outro mês, o ciclo
 * que fecha nele. Só o já lançado (sem estimativa de ritmo).
 */
export const selectCardProjections = (state: StoreState) =>
  cardProjections(
    selectCards(state),
    state.data.fixedExpenses,
    state.data.variableExpenses,
    state.data.installments,
    state.data.monthOverrides,
    state.viewMonth,
    state.today
  );

const payableBills = memoizeByRefs(
  (
    cards: StoreState['data']['cards'],
    fixedExpenses: StoreState['data']['fixedExpenses'],
    variableExpenses: StoreState['data']['variableExpenses'],
    installments: StoreState['data']['installments'],
    monthOverrides: StoreState['data']['monthOverrides'],
    viewMonth: string,
    today: string
  ): Record<string, CardCycleBill> =>
    Object.fromEntries(
      cards.map((card) => [
        card.id,
        selectPayableBill(
          card,
          { fixedExpenses, variableExpenses, installments, monthOverrides },
          viewMonth,
          today
        ),
      ])
    )
);

/** A fatura que "paguei {cartão}" marca, por cartão (a anterior não paga, ou a mostrada). */
export const selectPayableBills = (state: StoreState) =>
  payableBills(
    state.data.cards,
    state.data.fixedExpenses,
    state.data.variableExpenses,
    state.data.installments,
    state.data.monthOverrides,
    state.viewMonth,
    state.today
  );
