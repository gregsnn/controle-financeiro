import { describe, expect, it } from 'vitest';
import { OVERRIDE_TYPES } from '../domain/constants';
import type { CardBillItem, MonthOverride, MonthView, VariableExpense } from '../domain/types';
import { selectCardBillGaps, type CardBillData } from './cardCycle';
import { selectMonthMargin, simulateSpend } from './monthMargin';

const SANTANDER: CardBillItem = { id: 'card_san', name: 'Santander', closingDay: 25, dueDay: 5 };

const variable = (id: string, date: string, amount: number): VariableExpense => ({
  id,
  name: id,
  amount,
  date,
  monthKey: date.slice(0, 7),
  category: 'outro',
  paymentMethod: 'cartao',
  card: 'card_san',
  paid: false,
  notes: '',
});

const informed = (monthKey: string, amount: number): MonthOverride => ({
  id: `ov_${monthKey}`,
  type: OVERRIDE_TYPES.CARD_BILL_AMOUNT,
  itemId: 'card_san',
  monthKey,
  amount,
});

const data = (overrides: MonthOverride[]): CardBillData => ({
  fixedExpenses: [],
  installments: [],
  variableExpenses: [variable('mercado', '2026-12-10', 1002.35)],
  monthOverrides: overrides,
});

describe('selectCardBillGaps', () => {
  it('fatura informada acima do lançado vira gasto do mês do fechamento', () => {
    expect(selectCardBillGaps([SANTANDER], data([informed('2026-12', 4512.4)]), '2026-12')).toEqual(
      [{ cardId: 'card_san', name: 'Santander', informed: 4512.4, launched: 1002.35, gap: 3510.05 }]
    );
  });

  it('a fatura informada de janeiro não pesa em dezembro', () => {
    expect(selectCardBillGaps([SANTANDER], data([informed('2027-01', 4512.4)]), '2026-12')).toEqual(
      []
    );
  });

  it('informada igual ou menor que o lançado não muda nada', () => {
    expect(selectCardBillGaps([SANTANDER], data([informed('2026-12', 900)]), '2026-12')).toEqual(
      []
    );
    expect(selectCardBillGaps([SANTANDER], data([]), '2026-12')).toEqual([]);
  });
});

describe('margem com fatura acima do lançado', () => {
  const view: MonthView = {
    revenues: [
      {
        id: 'r',
        name: 'Salário',
        baseAmount: 4900,
        amount: 4900,
        received: true,
        active: true,
        startMonth: '2026-01',
        endMonth: null,
        notes: '',
      },
    ],
    fixedExpenses: [],
    installments: [],
    variableExpenses: [variable('mercado', '2026-12-10', 1002.35)],
  } as unknown as MonthView;

  it('a diferença sai da sobra e acende o alerta (DADOS-23: "Apertando", não "Estourou", com sobra)', () => {
    const base = selectMonthMargin({ monthView: view, monthKey: '2026-12', today: '2026-12-14' });
    const withGap = selectMonthMargin({
      monthView: view,
      monthKey: '2026-12',
      today: '2026-12-14',
      billGap: 3510.05,
    });
    expect(base.S).toBeCloseTo(3897.65, 2);
    expect(withGap.G).toBe(3510.05);
    expect(withGap.V).toBe(1002.35);
    expect(withGap.S).toBeCloseTo(387.6, 2);
    expect(withGap.status).toBe('warn');
    // DADOS-22: a diferença para o previsto conta a fatura acima do lançado.
    expect(withGap.diff).toBeCloseTo(1002.35 + 3510.05 - withGap.Ereal, 2);
  });

  it('o impacto ao vivo mantém a fatura na conta', () => {
    const margin = selectMonthMargin({
      monthView: view,
      monthKey: '2026-12',
      today: '2026-12-14',
      billGap: 3510.05,
    });
    expect(simulateSpend(margin, 10).S).toBeCloseTo(377.6, 2);
  });
});
