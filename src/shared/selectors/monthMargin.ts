import type { MonthView } from '../domain/types';
import { daysInMonth } from '../lib/dates';

/**
 * Margem do mês (spec, "Margem do mês: fórmulas"). Função pura: recebe a visão do mês,
 * o mês e a data local de hoje. Os cálculos são feitos em centavos inteiros; o
 * resultado volta em reais.
 *
 * Fica em `shared/` (e não em `features/today`) porque Hoje, a captura (impacto) e o
 * menu lateral do shell usam o mesmo cálculo.
 */
export const MARGIN_THRESHOLDS = {
  /** Ritmo até aqui é "no ritmo". */
  paceOk: 1.0,
  /** Ritmo acima disso é "estourou". */
  paceWarn: 1.2,
  /** Sobra abaixo desta fração do Livre acende "apertando"... */
  lowSlackRatio: 0.1,
  /** ...desde que ainda faltem mais que estes dias. */
  lowSlackMinDays: 3,
  /** Piso de dias no gasto esperado (evita vermelho falso no início do mês). */
  expectedFloorDays: 3,
} as const;

export type MarginStatus = 'ok' | 'warn' | 'over' | 'neutral';
export type MarginTense = 'past' | 'current' | 'future';
export type MarginReason = 'normal' | 'noRevenue' | 'negativeBase';

export interface MonthMargin {
  tense: MarginTense;
  status: MarginStatus;
  reason: MarginReason;
  /** Receitas previstas (recebidas ou não). */
  R: number;
  /** Parte de `R` já recebida. */
  Rrec: number;
  /** `R − Rrec`. */
  toReceive: number;
  /** Fixas do mês (com override), pagas ou não. */
  F: number;
  /** Parcelas que vencem no mês. */
  P: number;
  /** Livre para gastar: `R − F − P`. */
  L: number;
  /** Variáveis do mês (inclui as com data adiante: entram na sobra). */
  V: number;
  /**
   * Variáveis com data até hoje: base do ritmo e da régua. Um gasto agendado para o dia
   * 30 não é "gasto até hoje" e não pode acender "Apertando" no dia 14.
   */
  Vtoday: number;
  /**
   * Faturas informadas acima do lançado (`selectCardBillGaps`): gasto já feito que não
   * está lançado no app.
   */
  G: number;
  /** Sobra: `L − V − G`. */
  S: number;
  /** Dias do mês. */
  D: number;
  /** Dia de hoje (corrente), `D` no passado e 0 no futuro. */
  d: number;
  /** Dias restantes contando hoje. */
  dr: number;
  /** Pode gastar por dia (`max(S,0)/dr` no corrente, `max(S,0)/D` no futuro); `null` sem sentido. */
  Q: number | null;
  /** Gasto esperado até hoje: `L × max(d, 3) / D`. */
  E: number;
  /** Ritmo `Vtoday / E`; `null` quando não se aplica. */
  r: number | null;
  /** Plano diário original (`L / D`) quando há Livre. */
  perDayPlan: number | null;
  /** Variáveis com data de hoje (só no mês corrente). */
  Vday: number;
  /**
   * Cota de hoje: o que sobrava ao começar o dia dividido pelos dias restantes,
   * `max(S + Vday, 0) / dr`. `null` fora do mês corrente ou sem Livre.
   */
  cota: number | null;
  /** Quanto da cota de hoje ainda cabe: `cota − Vday` (negativo quando passou). */
  leftToday: number | null;
}

export interface MonthMarginInput {
  monthView: MonthView;
  /** `YYYY-MM`. */
  monthKey: string;
  /** Data local de hoje, `YYYY-MM-DD`. */
  today: string;
  /** Soma das faturas informadas acima do lançado, em reais. */
  billGap?: number;
}

const cents = (value: unknown) => Math.round(Number(value || 0) * 100);
const sumCents = <T>(items: readonly T[], pick: (item: T) => unknown) =>
  items.reduce((total, item) => total + cents(pick(item)), 0);
const reais = (value: number) => value / 100;

/** Totais do mês em centavos: tudo de que a margem depende. */
interface MarginTotals {
  tense: MarginTense;
  D: number;
  d: number;
  dr: number;
  R: number;
  Rrec: number;
  F: number;
  P: number;
  V: number;
  Vtoday: number;
  Vday: number;
  G: number;
}

function tenseOf(monthKey: string, today: string): MarginTense {
  const current = today.slice(0, 7);
  if (monthKey < current) return 'past';
  if (monthKey > current) return 'future';
  return 'current';
}

export function selectMonthMargin({
  monthView,
  monthKey,
  today,
  billGap = 0,
}: MonthMarginInput): MonthMargin {
  const tense = tenseOf(monthKey, today);
  const D = daysInMonth(monthKey);
  const d = tense === 'current' ? Number(today.slice(8, 10)) : tense === 'past' ? D : 0;
  const dr = tense === 'current' ? D - d + 1 : tense === 'future' ? D : 0;

  const R = sumCents(monthView.revenues, (item) => item.amount);
  const Rrec = sumCents(
    monthView.revenues.filter((item) => item.received),
    (item) => item.amount
  );
  const F = sumCents(monthView.fixedExpenses, (item) => item.amount);
  const P = sumCents(monthView.installments, (item) => item.installmentValue);
  const V = sumCents(monthView.variableExpenses, (item) => item.amount);
  const Vtoday =
    tense === 'current'
      ? sumCents(
          monthView.variableExpenses.filter((item) => !item.date || item.date <= today),
          (item) => item.amount
        )
      : tense === 'past'
        ? V
        : 0;
  const Vday =
    tense === 'current'
      ? sumCents(
          monthView.variableExpenses.filter((item) => item.date === today),
          (item) => item.amount
        )
      : 0;
  const G = cents(billGap);
  return computeMargin({ tense, D, d, dr, R, Rrec, F, P, V, Vtoday, Vday, G });
}

function computeMargin({
  tense,
  D,
  d,
  dr,
  R,
  Rrec,
  F,
  P,
  V,
  Vtoday,
  Vday,
  G,
}: MarginTotals): MonthMargin {
  const T = MARGIN_THRESHOLDS;
  const L = R - F - P;
  const S = L - V - G;
  const E =
    tense === 'current'
      ? Math.round((L * Math.max(d, T.expectedFloorDays)) / D)
      : tense === 'past'
        ? L
        : 0;

  let status: MarginStatus;
  let reason: MarginReason = 'normal';
  let r: number | null = null;
  let Q: number | null = null;
  let cota: number | null = null;

  if (R <= 0) {
    status = 'neutral';
    reason = 'noRevenue';
  } else if (L <= 0) {
    status = 'over';
    reason = 'negativeBase';
  } else if (tense === 'past') {
    status = S < 0 ? 'over' : 'ok';
  } else if (tense === 'future') {
    status = 'neutral';
    // Gastos já lançados para o mês futuro também saem do "por dia" (mesmo número da conta).
    Q = Math.max(S, 0) / D;
  } else {
    // A fatura acima do lançado já foi gasta: conta no ritmo até hoje.
    r = E > 0 ? (Vtoday + G) / E : 0;
    Q = Math.max(S, 0) / dr;
    cota = Math.max(S + Vday, 0) / dr;
    if (S < 0 || r > T.paceWarn) status = 'over';
    else if (r > T.paceOk || (S < T.lowSlackRatio * L && dr > T.lowSlackMinDays)) status = 'warn';
    else status = 'ok';
  }

  return {
    tense,
    status,
    reason,
    R: reais(R),
    Rrec: reais(Rrec),
    toReceive: reais(R - Rrec),
    F: reais(F),
    P: reais(P),
    L: reais(L),
    V: reais(V),
    Vtoday: reais(Vtoday),
    G: reais(G),
    S: reais(S),
    D,
    d,
    dr,
    Q: Q === null ? null : Math.round(Q) / 100,
    E: reais(E),
    r,
    perDayPlan: L > 0 ? Math.round(L / D) / 100 : null,
    Vday: reais(Vday),
    cota: cota === null ? null : Math.round(cota) / 100,
    leftToday: cota === null ? null : (Math.round(cota) - Vday) / 100,
  };
}

/**
 * A margem se um gasto variável de `amount` reais entrasse hoje: base do impacto ao vivo
 * do "Anotar gasto", antes de salvar. Fora do mês corrente o gasto só pesa na sobra.
 */
export function simulateSpend(margin: MonthMargin, amount: number): MonthMargin {
  const add = cents(amount);
  const current = margin.tense === 'current';
  return computeMargin({
    tense: margin.tense,
    D: margin.D,
    d: margin.d,
    dr: margin.dr,
    R: cents(margin.R),
    Rrec: cents(margin.Rrec),
    F: cents(margin.F),
    P: cents(margin.P),
    V: cents(margin.V) + add,
    Vtoday: cents(margin.Vtoday) + (current || margin.tense === 'past' ? add : 0),
    Vday: cents(margin.Vday) + (current ? add : 0),
    G: cents(margin.G),
  });
}
