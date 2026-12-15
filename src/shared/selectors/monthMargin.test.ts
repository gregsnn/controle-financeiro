import { describe, expect, it } from 'vitest';
import type { MonthView } from '../domain/types';
import { MARGIN_THRESHOLDS, selectMonthMargin } from './monthMargin';

const MONTH = '2026-12';

interface ViewInput {
  revenues?: Array<[number, boolean?]>;
  fixed?: number[];
  installments?: number[];
  variables?: number[];
}

function view({
  revenues = [],
  fixed = [],
  installments = [],
  variables = [],
}: ViewInput): MonthView {
  return {
    revenues: revenues.map(([amount, received = true], index) => ({
      id: `rev_${index}`,
      name: 'Receita',
      baseAmount: amount,
      amount,
      received,
      active: true,
      startMonth: '2026-01',
      endMonth: null,
      notes: '',
    })),
    fixedExpenses: fixed.map((amount, index) => ({
      id: `fix_${index}`,
      name: 'Fixa',
      amount,
      dueDay: 5,
      category: 'casa',
      paymentMethod: 'pix',
      active: true,
      startMonth: '2026-01',
      endMonth: null,
      notes: '',
      paid: index % 2 === 0,
    })),
    installments: installments.map((installmentValue, index) => ({
      id: `inst_${index}`,
      name: 'Parcela',
      installmentValue,
      totalInstallments: 10,
      currentInstallment: 2,
      card: 'card_1',
      category: 'outro',
      startMonth: '2026-11',
      active: true,
      closedAt: null,
      paid: false,
    })),
    variableExpenses: variables.map((amount, index) => ({
      id: `var_${index}`,
      name: 'Gasto',
      amount,
      date: `${MONTH}-02`,
      monthKey: MONTH,
      category: 'outro',
      paymentMethod: 'pix',
      card: null,
      paid: true,
      notes: '',
    })),
    totals: { despesasFixas: 0, despesasVariaveis: 0, receitas: 0, installments: 0 },
  };
}

// Livre de 3.100 em dezembro (31 dias): 100 por dia de plano.
const BASE = { revenues: [[5000]] as Array<[number]>, fixed: [1500], installments: [400] };
const margin = (
  variables: number[],
  today = '2026-12-14',
  monthKey = MONTH,
  extra: ViewInput = {}
) => selectMonthMargin({ monthView: view({ ...BASE, variables, ...extra }), monthKey, today });

describe('MARGIN_THRESHOLDS', () => {
  it('mantém os limiares da spec numa constante única', () => {
    expect(MARGIN_THRESHOLDS).toEqual({
      paceOk: 1.0,
      paceWarn: 1.2,
      lowSlackRatio: 0.1,
      lowSlackMinDays: 3,
      expectedFloorDays: 3,
    });
  });
});

describe('selectMonthMargin', () => {
  it('sem receita: neutro, sem ritmo', () => {
    const result = selectMonthMargin({
      monthView: view({ fixed: [1500], variables: [200] }),
      monthKey: MONTH,
      today: '2026-12-14',
    });
    expect(result).toMatchObject({ status: 'neutral', reason: 'noRevenue', r: null, Q: null });
    expect(result.L).toBe(-1500);
  });

  it('L ≤ 0: vermelho por base negativa, sem ritmo', () => {
    const result = margin([50], '2026-12-14', MONTH, { fixed: [4000], installments: [1500] });
    expect(result).toMatchObject({ status: 'over', reason: 'negativeBase', r: null, Q: null });
    expect(result.L).toBe(-500);
  });

  it('L = 0 também é base negativa', () => {
    expect(margin([], '2026-12-14', MONTH, { fixed: [4600] }).reason).toBe('negativeBase');
  });

  it('no ritmo: S, Q, E e r no dia 14', () => {
    const result = margin([1000]);
    expect(result).toMatchObject({
      tense: 'current',
      status: 'ok',
      reason: 'normal',
      R: 5000,
      F: 1500,
      P: 400,
      L: 3100,
      V: 1000,
      S: 2100,
      D: 31,
      d: 14,
      dr: 18,
      E: 1400,
      perDayPlan: 100,
    });
    // DADOS-20: por dia a partir de amanhã = sobra ÷ dias depois de hoje (2100 ÷ 17).
    expect(result.Q).toBeCloseTo(123.53, 2);
    expect(result.r).toBeCloseTo(1000 / 1400, 5);
  });

  it('apertando pelo ritmo (1 < r ≤ 1,2)', () => {
    const result = margin([1540]);
    expect(result.r).toBeCloseTo(1.1, 5);
    expect(result.status).toBe('warn');
  });

  it('ritmo exatamente 1,00 ainda é no ritmo; 1,20 ainda é apertando', () => {
    expect(margin([1400]).status).toBe('ok');
    expect(margin([1680]).status).toBe('warn');
  });

  it('apertando pela folga: S < 10% de L com mais de 3 dias restantes', () => {
    // Dia 28 (dr = 4): E = 2.800; V = 2.800 → r = 1, S = 300 < 310.
    const result = margin([2800], '2026-12-28');
    expect(result.r).toBe(1);
    expect(result.dr).toBe(4);
    expect(result.status).toBe('warn');
  });

  it('folga baixa com 3 dias ou menos não acende amarelo', () => {
    // Dia 29 (dr = 3): E = 2.900; V = 2.850 → r < 1, S = 250 < 310.
    expect(margin([2850], '2026-12-29').status).toBe('ok');
  });

  it('estourou por S < 0', () => {
    const result = margin([3200], '2026-12-30');
    expect(result.S).toBe(-100);
    expect(result.Q).toBe(0);
    expect(result.status).toBe('over');
  });

  it('DADOS-23: ritmo alto (r > 1,2) com sobra é "apertando", não "estourou"', () => {
    const result = margin([1700]);
    expect(result.S).toBeGreaterThan(0);
    expect(result.r).toBeGreaterThan(1.2);
    expect(result.status).toBe('warn');
    expect(margin([3200]).status).toBe('over');
  });

  it('dias 1 e 2 usam o piso de 3 dias no esperado', () => {
    const day1 = margin([250], '2026-12-01');
    expect(day1.E).toBe(300);
    expect(day1.status).toBe('ok');
    const day2 = margin([300], '2026-12-02');
    expect(day2.E).toBe(300);
    expect(day2.d).toBe(2);
    expect(day2.status).toBe('ok');
    // Sem o piso, R$ 150 no dia 1 seria ritmo 1,5 (vermelho falso).
    expect(margin([150], '2026-12-01').status).toBe('ok');
  });

  it('último dia: dr = 1, sem "por dia a partir de amanhã" e a cota é toda a sobra', () => {
    const result = margin([3000], '2026-12-31');
    expect(result).toMatchObject({ d: 31, dr: 1, E: 3100, Q: null, cota: 100, status: 'ok' });
  });

  it('mês passado: cor só pelo sinal, sem Q nem ritmo', () => {
    const positive = margin([2000], '2027-01-10');
    expect(positive).toMatchObject({ tense: 'past', status: 'ok', Q: null, r: null, S: 1100 });
    const negative = margin([3500], '2027-01-10');
    expect(negative).toMatchObject({ tense: 'past', status: 'over', S: -400 });
    // Mesmo com gasto alto em ritmo, o passado não fica amarelo.
    expect(margin([3000], '2027-01-10').status).toBe('ok');
  });

  it('mês futuro: neutro, Q = L / D, sem ritmo', () => {
    const result = margin([], '2026-11-20');
    expect(result).toMatchObject({ tense: 'future', status: 'neutral', d: 0, dr: 31, r: null });
    expect(result.Q).toBe(100);
  });

  it('receita a receber entra em R e aparece em toReceive', () => {
    const result = margin([1000], '2026-12-14', MONTH, {
      revenues: [
        [5000, true],
        [1200, false],
      ],
    });
    expect(result).toMatchObject({ R: 6200, Rrec: 5000, toReceive: 1200, L: 4300 });
  });

  it('fixas pagas e não pagas contam igual', () => {
    expect(margin([], '2026-12-14', MONTH, { fixed: [1000, 500] }).F).toBe(1500);
  });

  it('fatura com valor manual nunca entra na margem (não há campo para ela)', () => {
    const plain = margin([1000]);
    expect(plain.F + plain.P + plain.V).toBe(2900);
  });

  it('soma em centavos sem erro de ponto flutuante', () => {
    const result = margin([0.1, 0.2], '2026-12-14', MONTH, {
      fixed: [0.3],
      installments: [],
      revenues: [[1]],
    });
    expect(result.V).toBe(0.3);
    expect(result.L).toBe(0.7);
    expect(result.S).toBe(0.4);
  });
});
