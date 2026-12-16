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
  /**
   * Ritmo acima disso ainda é "apertando" (DADOS-23): "estourou" fica só para quando o
   * mês passou do livre (sobra negativa). Mantido para quem lê o limiar antigo.
   */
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
  /**
   * Pode gastar por dia (DADOS-20, um número só para "por dia"): no mês corrente, a sobra
   * dividida pelos dias que faltam depois de hoje, `max(S,0)/(dr−1)` (`null` no último
   * dia); no futuro, `max(S,0)/D`; `null` no passado. É o "por dia a partir de amanhã" da
   * prévia do Anotar, da confirmação e do Hoje.
   */
  Q: number | null;
  /** Gasto esperado até hoje, para o status: `L × max(d, 3) / D`. */
  E: number;
  /**
   * Esperado sem o piso de 3 dias (`L × d / D`): base do "a menos/a mais que o previsto"
   * (DADOS-41: o piso vale só para o status, não para o texto).
   */
  Ereal: number;
  /**
   * Quanto o gasto até hoje (com a fatura informada acima do lançado) está acima (+) ou
   * abaixo (−) do esperado: `Vtoday + G − Ereal` (DADOS-22).
   */
  diff: number;
  /** Primeiro dia do mês com uso do app (1 quando já havia uso antes do mês). */
  startDay: number;
  /**
   * Dias de uso no mês até hoje, contando hoje (`d − startDay + 1`): base do ritmo da
   * previsão e do aviso de primeiro mês (DADOS-33). O status continua contando do dia 1.
   */
  daysUsed: number;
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
  /**
   * O mesmo `leftToday` sem contar a receita ainda não recebida (DADOS-29):
   * `max(S − aReceber + Vday, 0)/dr − Vday`. `null` quando não há o que receber.
   */
  leftTodayReceived: number | null;
}

export interface MonthMarginInput {
  monthView: MonthView;
  /** `YYYY-MM`. */
  monthKey: string;
  /** Data local de hoje, `YYYY-MM-DD`. */
  today: string;
  /** Soma das faturas informadas acima do lançado, em reais. */
  billGap?: number;
  /**
   * Data do primeiro gasto anotado no app (`YYYY-MM-DD`), em qualquer mês. Quando ela cai
   * no mês corrente, o mês é o de início do uso (DADOS-33): os dias antes dela não são
   * "economia". Sem nenhum gasto, o início é hoje. `undefined` (não informado) é o dia 1.
   */
  firstUse?: string | null;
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
  /** Primeiro dia de uso no mês (1 fora do mês de início). */
  s: number;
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
  firstUse,
}: MonthMarginInput): MonthMargin {
  const tense = tenseOf(monthKey, today);
  const D = daysInMonth(monthKey);
  const d = tense === 'current' ? Number(today.slice(8, 10)) : tense === 'past' ? D : 0;
  const s = tense === 'current' ? startDayOf(firstUse, monthKey, d) : 1;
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
  return computeMargin({ tense, D, d, dr, R, Rrec, F, P, V, Vtoday, Vday, G, s });
}

/**
 * Primeiro dia de uso no mês corrente: o dia do primeiro gasto, se ele é deste mês; hoje,
 * se ainda não há gasto nenhum; 1 se o primeiro gasto é de um mês anterior (ou sem dado).
 */
export function startDayOf(firstUse: string | null | undefined, monthKey: string, d: number) {
  if (firstUse === undefined) return 1;
  if (firstUse === null) return d;
  const month = firstUse.slice(0, 7);
  if (month < monthKey) return 1;
  if (month > monthKey) return d;
  return Math.min(Math.max(Number(firstUse.slice(8, 10)) || 1, 1), d);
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
  s,
}: MarginTotals): MonthMargin {
  const T = MARGIN_THRESHOLDS;
  const L = R - F - P;
  const S = L - V - G;
  const daysUsed = tense === 'current' ? Math.max(d - s + 1, 1) : tense === 'past' ? D : 0;
  const E =
    tense === 'current'
      ? Math.round((L * Math.max(d, T.expectedFloorDays)) / D)
      : tense === 'past'
        ? L
        : 0;
  const Ereal = tense === 'current' ? Math.round((L * d) / D) : tense === 'past' ? L : 0;

  let status: MarginStatus;
  let reason: MarginReason = 'normal';
  let r: number | null = null;
  let Q: number | null = null;
  let cota: number | null = null;
  let cotaReceived: number | null = null;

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
    Q = dr > 1 ? Math.max(S, 0) / (dr - 1) : null;
    cota = Math.max(S + Vday, 0) / dr;
    if (R > Rrec) cotaReceived = Math.max(S - (R - Rrec) + Vday, 0) / dr;
    // DADOS-23: "estourou" só quando o mês passou do livre; ritmo alto é "apertando".
    if (S < 0) status = 'over';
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
    Ereal: reais(Ereal),
    diff: tense === 'current' ? reais(Vtoday + G - Ereal) : tense === 'past' ? reais(V + G - L) : 0,
    startDay: s,
    daysUsed,
    r,
    perDayPlan: L > 0 ? Math.round(L / D) / 100 : null,
    Vday: reais(Vday),
    cota: cota === null ? null : Math.round(cota) / 100,
    leftToday: cota === null ? null : (Math.round(cota) - Vday) / 100,
    leftTodayReceived: cotaReceived === null ? null : (Math.round(cotaReceived) - Vday) / 100,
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
    s: margin.startDay,
  });
}

/**
 * Hoje passou do que podia gastar (antes do último dia, com o mês ainda com sobra). O herói
 * e o menu lateral trocam juntos o selo e a cor para "apertando" (DADOS-28).
 */
export function todayOver(margin: MonthMargin): boolean {
  return (
    margin.tense === 'current' &&
    margin.S >= 0 &&
    margin.dr > 1 &&
    margin.leftToday !== null &&
    margin.leftToday < 0
  );
}

/** Estado mostrado no selo: "no ritmo" vira "apertando" quando hoje passou (DADOS-28). */
export function shownStatus(margin: MonthMargin): MarginStatus {
  return todayOver(margin) && margin.status === 'ok' ? 'warn' : margin.status;
}

/**
 * Régua do dia (DADOS-21): a mesma no Mapa do mês e em Lançamentos. Até 80% da régua é
 * "dentro"; de 80% até a régua, "quase no limite"; passou da régua, "acima" (USO-20: quem
 * passou nunca é "perto").
 */
export const NEAR_RATIO = 0.8;
export type DayLevel = 'ok' | 'near' | 'over';

export function dayLevel(value: number, reference: number): DayLevel {
  const spent = cents(value);
  const ref = cents(reference);
  if (spent > ref) return 'over';
  return ref > 0 && spent > ref * NEAR_RATIO ? 'near' : 'ok';
}

/**
 * Hoje a régua é o que dava para gastar hoje (a cota). No último dia a cota é a sobra
 * inteira do mês (DADOS-29), então a régua volta a ser o plano do dia.
 */
export function usesTodayReference(margin: MonthMargin, day: number): boolean {
  return margin.tense === 'current' && day === margin.d && margin.dr > 1 && margin.cota !== null;
}

/**
 * A régua de um dia (`day` de 1 a D): hoje, o que dava para gastar hoje ao começar o dia
 * (a cota, que já conta o que sobrou dos outros dias); nos outros dias, o plano do dia.
 * `null` quando não há plano (sem livre).
 */
export function dayReference(margin: MonthMargin, day: number): number | null {
  return usesTodayReference(margin, day) ? margin.cota : margin.perDayPlan;
}
