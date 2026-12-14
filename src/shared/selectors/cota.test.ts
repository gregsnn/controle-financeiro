import { describe, expect, it } from 'vitest';
import type { MonthView, VariableExpense } from '../domain/types';
import { selectDailySpend } from './dailySpend';
import { selectMonthMargin, simulateSpend } from './monthMargin';

const MONTH = '2026-12';
const TODAY = '2026-12-14';

const spend = (amount: number, date: string): VariableExpense => ({
  id: `var_${date}_${amount}`,
  name: 'Gasto',
  amount,
  date,
  monthKey: date.slice(0, 7),
  category: 'outro',
  paymentMethod: 'pix',
  card: null,
  paid: true,
  notes: '',
});

// Livre de 3.100 em dezembro: 100 por dia de plano.
function view(variableExpenses: VariableExpense[]): MonthView {
  return {
    revenues: [
      {
        id: 'rev',
        name: 'Salário',
        baseAmount: 5000,
        amount: 5000,
        received: true,
        active: true,
        startMonth: '2026-01',
        endMonth: null,
        notes: '',
      },
    ],
    fixedExpenses: [
      {
        id: 'fix',
        name: 'Aluguel',
        amount: 1900,
        dueDay: 5,
        category: 'casa',
        paymentMethod: 'pix',
        active: true,
        startMonth: '2026-01',
        endMonth: null,
        notes: '',
        paid: true,
      },
    ],
    installments: [],
    variableExpenses,
    totals: { despesasFixas: 0, despesasVariaveis: 0, receitas: 0, installments: 0 },
  };
}

const margin = (items: VariableExpense[], today = TODAY, monthKey = MONTH) =>
  selectMonthMargin({ monthView: view(items), monthKey, today });

describe('cota do dia', () => {
  it('divide o que sobrava ao começar o dia pelos dias restantes, contando hoje', () => {
    const result = margin([spend(1300, '2026-12-03'), spend(60, TODAY)]);
    // Sobrava 3.100 − 1.300 = 1.800 para 18 dias: cota de 100; gastou 60 hoje.
    expect(result.Vday).toBe(60);
    expect(result.cota).toBe(100);
    expect(result.leftToday).toBe(40);
  });

  it('fica negativa quando o gasto de hoje passa da cota', () => {
    const result = margin([spend(1300, '2026-12-03'), spend(160, TODAY)]);
    expect(result.leftToday).toBe(-60);
  });

  it('gasto agendado para depois de hoje também sai da cota', () => {
    const result = margin([spend(1300, '2026-12-03'), spend(180, '2026-12-28')]);
    expect(result.cota).toBe(90);
  });

  it('não existe fora do mês corrente', () => {
    expect(margin([], TODAY, '2026-11').cota).toBeNull();
    expect(margin([], TODAY, '2027-01').cota).toBeNull();
  });
});

describe('simulateSpend', () => {
  it('é igual a lançar o gasto hoje e recalcular', () => {
    const items = [spend(1300, '2026-12-03'), spend(60, TODAY)];
    const simulated = simulateSpend(margin(items), 230);
    const real = margin([...items, spend(230, TODAY)]);
    expect(simulated).toEqual(real);
  });

  it('piora o estado quando o gasto passa do livre', () => {
    const simulated = simulateSpend(margin([spend(1300, '2026-12-03')]), 2000);
    expect(simulated.status).toBe('over');
    expect(simulated.S).toBe(-200);
  });
});

describe('selectDailySpend', () => {
  it('soma por dia, ignora outros meses e itens sem data', () => {
    const daily = selectDailySpend(
      view([
        spend(10.1, '2026-12-01'),
        spend(0.2, '2026-12-01'),
        spend(50, '2026-12-31'),
        spend(99, '2026-11-30'),
        spend(5, ''),
      ]),
      MONTH
    );
    expect(daily).toHaveLength(31);
    expect(daily[0]).toBe(10.3);
    expect(daily[30]).toBe(50);
    expect(daily.reduce((a, b) => a + b, 0)).toBeCloseTo(60.3);
  });
});
