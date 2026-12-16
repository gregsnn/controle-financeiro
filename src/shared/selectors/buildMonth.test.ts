import { describe, expect, it } from 'vitest';
import { OVERRIDE_TYPES } from '../domain/constants';
import { emptyFinanceData } from '../persistence/schema';
import { buildMonthView } from './buildMonth';

describe('buildMonthView', () => {
  it('calculates totals correctly', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [
        {
          id: '1',
          name: 'Aluguel',
          amount: 1500,
          dueDay: 5,
          category: 'aluguel',
          paymentMethod: 'boleto',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
        {
          id: '2',
          name: 'Internet',
          amount: 120,
          dueDay: 10,
          category: 'telefone',
          paymentMethod: 'pix',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      revenues: [
        {
          id: '1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
    };

    const result = buildMonthView(state);

    expect(result.totals.receitas).toBe(5000);
    expect(result.totals.despesasFixas).toBe(1620);
  });

  it('includes variable expenses in the selected month totals', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      revenues: [
        {
          id: 'r1',
          name: 'Salario',
          baseAmount: 1000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      variableExpenses: [
        {
          id: 'v1',
          name: 'Mercado',
          amount: 120,
          date: '2026-04-10',
          monthKey: '2026-04',
          category: 'casa',
          paymentMethod: 'pix',
          card: null,
          paid: true,
          notes: '',
        },
        {
          id: 'v2',
          name: 'Outro mes',
          amount: 90,
          date: '2026-05-01',
          monthKey: '2026-05',
          category: 'outro',
          paymentMethod: 'pix',
          card: null,
          paid: true,
          notes: '',
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.variableExpenses).toHaveLength(1);
    expect(result.totals.despesasVariaveis).toBe(120);
    expect(result.totals.despesas).toBe(120);
    expect(result.totals.saldo).toBe(880);
  });

  it('soma em centavos, sem erro de arredondamento (0,10 + 0,20 = 0,30)', () => {
    const expense = (id: string, amount: number) => ({
      id,
      name: id,
      amount,
      date: '2026-04-10',
      monthKey: '2026-04',
      category: 'outro',
      paymentMethod: 'pix',
      card: null,
      paid: true,
      notes: '',
    });
    const result = buildMonthView({
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      variableExpenses: [expense('a', 0.1), expense('b', 0.2)],
    });

    expect(result.totals.despesasVariaveis).toBe(0.3);
    expect(result.totals.saldo).toBe(-0.3);
  });

  it('includes revenues with null endMonth (infinite) for future months', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-05-15'),
      fixedExpenses: [],
      revenues: [
        {
          id: '1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [],
    };

    const result = buildMonthView(state);

    expect(result.revenues).toHaveLength(1);
    expect(result.totals.receitas).toBe(5000);
  });

  it('applies monthly received status overrides to revenues', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-05-01'),
      revenues: [
        {
          id: 'r1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          paymentDay: 30,
          recurring: true,
          endMonth: null,
          notes: '',
        },
      ],
      monthOverrides: [
        {
          id: 'ovr-rev',
          type: OVERRIDE_TYPES.REVENUE_PAYMENT,
          itemId: 'r1',
          monthKey: '2026-05',
          paid: true,
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.revenues[0].received).toBe(true);
  });

  it('includes non-recurring revenue only in its start month', () => {
    const state = {
      ...emptyFinanceData(),
      fixedExpenses: [],
      revenues: [
        {
          id: '1',
          name: 'Freelance',
          baseAmount: 1200,
          active: true,
          recurring: false,
          paymentDay: 12,
          startMonth: '2026-04',
          endMonth: null,
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [],
    };

    const april = buildMonthView({ ...state, currentDate: new Date('2026-04-15') });
    const may = buildMonthView({ ...state, currentDate: new Date('2026-05-15') });

    expect(april.revenues).toHaveLength(1);
    expect(april.totals.receitas).toBe(1200);
    expect(may.revenues).toHaveLength(0);
    expect(may.totals.receitas).toBe(0);
  });

  it('includes revenues starting in future month', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date(2026, 4, 1), // May 2026 (month is 0-indexed)
      fixedExpenses: [],
      revenues: [
        {
          id: '1',
          name: 'Salario Extra',
          baseAmount: 2000,
          active: true,
          startMonth: '2026-05',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [],
    };

    const result = buildMonthView(state);

    expect(result.revenues).toHaveLength(1);
    expect(result.totals.receitas).toBe(2000);
  });

  it('handles May 2026 correctly (month is 0-indexed in Date constructor)', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date(2026, 4, 15), // May = month 4 (0-indexed)
      fixedExpenses: [],
      revenues: [
        {
          id: '1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
        {
          id: '2',
          name: 'Salario Extra',
          baseAmount: 2000,
          active: true,
          startMonth: '2026-05',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [],
    };

    const result = buildMonthView(state);

    expect(result.revenues).toHaveLength(2);
    expect(result.totals.receitas).toBe(7000);
  });

  it('includes revenues with null endMonth (infinite) for current month', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [],
      revenues: [
        {
          id: '1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [],
    };

    const result = buildMonthView(state);

    expect(result.revenues).toHaveLength(1);
    expect(result.totals.receitas).toBe(5000);
  });

  it('filters inactive items', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [
        {
          id: '1',
          name: 'Ativa',
          amount: 100,
          dueDay: 5,
          category: 'outro',
          paymentMethod: 'boleto',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
        {
          id: '2',
          name: 'Inativa',
          amount: 200,
          dueDay: 5,
          category: 'outro',
          paymentMethod: 'boleto',
          active: false,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      revenues: [],
      installments: [],
    };

    const result = buildMonthView(state);

    expect(result.fixedExpenses).toHaveLength(1);
    expect(result.fixedExpenses[0].name).toBe('Ativa');
  });

  it('keeps historical months after a recurring item is closed', () => {
    const baseState = {
      ...emptyFinanceData(),
      fixedExpenses: [
        {
          id: '1',
          name: 'Internet',
          amount: 120,
          dueDay: 5,
          category: 'telefone',
          paymentMethod: 'pix',
          active: true,
          startMonth: '2026-01',
          endMonth: '2026-07',
          notes: '',
        },
      ],
      revenues: [
        {
          id: 'r1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: '2026-07',
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [],
    };

    const july = buildMonthView({ ...baseState, currentDate: new Date('2026-07-15') });
    const august = buildMonthView({ ...baseState, currentDate: new Date('2026-08-15') });

    expect(july.fixedExpenses).toHaveLength(1);
    expect(july.revenues).toHaveLength(1);
    expect(august.fixedExpenses).toHaveLength(0);
    expect(august.revenues).toHaveLength(0);
  });

  it('applies overrides to amounts', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [
        {
          id: '1',
          name: 'Internet',
          amount: 120,
          dueDay: 5,
          category: 'telefone',
          paymentMethod: 'pix',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      revenues: [],
      installments: [],
      monthOverrides: [
        {
          id: 'o1',
          type: OVERRIDE_TYPES.FIXED_EXPENSE,
          itemId: '1',
          monthKey: '2026-04',
          amount: 100,
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.fixedExpenses[0].amount).toBe(100);
  });

  it('applies revenue overrides (name) for current month', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [],
      revenues: [
        {
          id: 'r1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [
        {
          id: 'o1',
          type: OVERRIDE_TYPES.REVENUE,
          itemId: 'r1',
          monthKey: '2026-04',
          name: 'Salario Ajustado',
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.revenues[0].name).toBe('Salario Ajustado');
    expect(result.totals.receitas).toBe(5000);
  });

  it('hides revenue when override.hidden is true for the month', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [],
      revenues: [
        {
          id: 'r1',
          name: 'Salario',
          baseAmount: 5000,
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          category: 'outro',
          notes: '',
        },
      ],
      installments: [],
      monthOverrides: [
        {
          id: 'o1',
          type: OVERRIDE_TYPES.REVENUE,
          itemId: 'r1',
          monthKey: '2026-04',
          hidden: true,
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.revenues).toHaveLength(0);
    expect(result.totals.receitas).toBe(0);
  });

  it('calculates installment progress', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [],
      revenues: [],
      installments: [
        {
          id: '1',
          name: 'TV',
          totalInstallments: 12,
          currentInstallment: 1,
          installmentValue: 100,
          card: 'nubank',
          category: 'outro',
          startMonth: '2026-01',
          active: true,
          closedAt: null,
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.installments).toHaveLength(1);
    expect(result.installments[0].currentInstallment).toBe(4);
  });

  it('marks paid items', () => {
    const state = {
      ...emptyFinanceData(),
      currentDate: new Date('2026-04-15'),
      fixedExpenses: [
        {
          id: '1',
          name: 'Aluguel',
          amount: 1500,
          dueDay: 5,
          category: 'aluguel',
          paymentMethod: 'boleto',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      revenues: [],
      installments: [],
      monthOverrides: [
        {
          id: 'o1',
          type: OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT,
          itemId: '1',
          monthKey: '2026-04',
          paid: true,
        },
      ],
    };

    const result = buildMonthView(state);

    expect(result.fixedExpenses[0].paid).toBe(true);
  });

  it('receita do mês corrente fica a confirmar no dia (hoje informado, não o relógio)', () => {
    const state = {
      ...emptyFinanceData(),
      revenues: [
        {
          id: 'r1',
          name: 'Salário',
          baseAmount: 1000,
          active: true,
          startMonth: '2030-01',
          endMonth: null,
          paymentDay: 20,
          recurring: true,
          notes: '',
        },
      ],
    };
    const may = new Date(2030, 4, 1);
    const before = buildMonthView({ ...state, today: '2030-05-19' }, may).revenues[0];
    const onDay = buildMonthView({ ...state, today: '2030-05-20' }, may).revenues[0];
    expect([before.received, before.toConfirm]).toEqual([false, false]);
    // DADOS-32: chegar o dia não confirma o recebimento.
    expect([onDay.received, onDay.toConfirm]).toEqual([false, true]);
    // Mês passado continua recebido por padrão (histórico de quem já usa não muda).
    expect(buildMonthView({ ...state, today: '2030-06-02' }, may).revenues[0].received).toBe(true);
  });
});
