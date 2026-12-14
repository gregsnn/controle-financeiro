import { getMonthRevenueAmounts } from '../domain/overrides/facade';
import type { MonthView } from '../domain/types';
import { enrichCardsWithColors } from '../lib/bankColors';
import { parseMonthKey } from '../lib/dates';
import { memoizeByRefs } from '../lib/memo';
import { buildMonthView } from '../selectors/buildMonth';
import {
  projectCardBill,
  selectCardCycle,
  selectCardBillGaps,
  selectClosedCycle,
  type CardBillGap,
  type OpenCycle,
  type ProjectedCardBill,
} from '../selectors/cardCycle';
import { selectDailySpend } from '../selectors/dailySpend';
import { selectMonthMargin } from '../selectors/monthMargin';
import type { StoreState } from './financeStore';

/** Seletores do store: todos devolvem a mesma referência enquanto a fatia não muda. */

export const selectStatus = (state: StoreState) => state.status;
export const selectViewMonth = (state: StoreState) => state.viewMonth;
export const selectSaveFailed = (state: StoreState) => state.saveFailed;
export const selectTheme = (state: StoreState) => state.data.settings.theme;
export const selectFixedExpenses = (state: StoreState) => state.data.fixedExpenses;
export const selectVariableExpenses = (state: StoreState) => state.data.variableExpenses;
export const selectInstallments = (state: StoreState) => state.data.installments;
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

const monthMargin = memoizeByRefs(
  (view: MonthView, viewMonth: string, today: string, gaps: CardBillGap[]) =>
    selectMonthMargin({
      monthView: view,
      monthKey: viewMonth,
      today,
      billGap: gaps.reduce((total, item) => total + Math.round(item.gap * 100), 0) / 100,
    })
);

/** Margem do mês visualizado (Hoje, impacto da captura e menu lateral). */
export const selectViewMonthMargin = (state: StoreState) =>
  monthMargin(selectMonthView(state), state.viewMonth, state.today, selectViewMonthBillGaps(state));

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
      const closedCycle = selectClosedCycle(card, viewMonth, today);
      return {
        card,
        cycle,
        bill: projectCardBill(card, cycle, data),
        closed: closedCycle
          ? { cycle: closedCycle, bill: projectCardBill(card, closedCycle, data) }
          : null,
      };
    })
);

export interface CardProjection {
  card: StoreState['data']['cards'][number];
  cycle: OpenCycle;
  bill: ProjectedCardBill;
  /** Fatura que fechou neste mês antes de hoje (só no mês corrente). */
  closed: { cycle: OpenCycle; bill: ProjectedCardBill } | null;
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
