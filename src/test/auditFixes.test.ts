import { describe, expect, it } from 'vitest';
import { parseAmount } from '../features/capture/engine/amountParser';
import { parseCaptureDate } from '../features/capture/engine/dateParser';
import { parseDescription } from '../features/capture/engine/descriptionParser';
import { parseCaptureInput } from '../features/capture/engine/parser';
import { captureTestContext } from '../features/capture/engine/captureFixtures';
import { OVERRIDE_TYPES } from '../shared/domain/constants';
import { buildMonthView } from '../shared/selectors/buildMonth';
import { isCardBillPaid, selectCardCycle, selectClosedCycle } from '../shared/selectors/cardCycle';
import { selectMonthMargin } from '../shared/selectors/monthMargin';
import { parseMonthKey } from '../shared/lib/dates';
import { createMonthOverrideActions } from '../shared/state/useMonthOverridesActions';
import { card, fixed, installment, revenue, TODAY, variable } from './fixtures';
import { createTestStore } from './renderWithStore';

/** Regressões da auditoria de dezembro de 2026 (um teste por bug corrigido). */

describe('compromissos-1: encerrar receita avulsa', () => {
  it('receita "apenas este mês" encerrada sai do mês', () => {
    const item = revenue({ recurring: false, startMonth: '2026-12', endMonth: '2026-11' });
    const view = buildMonthView(
      { fixedExpenses: [], installments: [], revenues: [item], monthOverrides: [] },
      parseMonthKey('2026-12')
    );
    expect(view.revenues).toHaveLength(0);
  });
});

describe('captura-2 e captura-7: datas inexistentes', () => {
  const options = { today: '2026-12-14' };

  it('29 de fevereiro em ano não bissexto é inválida', () => {
    expect(parseCaptureDate('mercado 45,90 dia 29 de fevereiro', '2026-12', options)).toEqual({
      invalid: true,
      text: '29/02',
    });
  });

  it('31/11 é inválida, não vira hoje', () => {
    expect(parseCaptureDate('mercado 45,90 31/11', '2026-12', options)).toEqual({
      invalid: true,
      text: '31/11',
    });
  });

  it('mês sem ano fica no ano mais perto do mês visto', () => {
    expect(parseCaptureDate('dentista 5 de janeiro', '2026-12', options)?.date).toBe('2027-01-05');
    expect(parseCaptureDate('farmacia 10 de outubro', '2026-12', options)?.date).toBe('2026-10-10');
  });

  it('o rascunho com data inválida vai para a conferência pedindo o dia', () => {
    const draft = parseCaptureInput('mercado 45,90 31/11', {
      ...captureTestContext,
      currentMonthKey: '2026-12',
      today: '2026-12-14',
    }).draft;
    expect(draft.fields.date).toBeUndefined();
    expect(draft.missingFields).toContain('day');
    expect(draft.warnings.length).toBeGreaterThan(0);
  });
});

describe('captura-6 e captura-9: valores', () => {
  it('milhar com centavos não fica na descrição', () => {
    expect(parseDescription('mercado 12.345,67', [])).toBe('mercado');
    expect(parseDescription('fatura 1.500,00', [])).toBe('fatura');
  });

  it('valor negativo é marcado, não vira gasto positivo', () => {
    expect(parseAmount('mercado -50')).toMatchObject({ amount: 50, negative: true });
    const draft = parseCaptureInput('mercado -50', captureTestContext).draft;
    expect(draft.fields.amount).toBeUndefined();
    expect(draft.fields.amountNegative).toBe(true);
  });
});

describe('cartoes-4: fatura que fechou no mês aparece', () => {
  const nubank = card({ closingDay: 3, dueDay: 10 });

  it('no mês corrente, depois do fechamento, há a fatura fechada além do ciclo aberto', () => {
    const closed = selectClosedCycle(nubank, '2026-12', '2026-12-14');
    expect(closed).toMatchObject({ start: '2026-11-04', end: '2026-12-03', dueDate: '2026-12-10' });
    expect(selectCardCycle(nubank, '2026-12', '2026-12-14').end).toBe('2027-01-03');
  });

  it('antes do fechamento ou fora do mês corrente não há fatura fechada', () => {
    expect(selectClosedCycle(nubank, '2026-12', '2026-12-02')).toBeNull();
    expect(selectClosedCycle(nubank, '2027-01', '2026-12-14')).toBeNull();
  });
});

describe('cartoes-1 e cartoes-3: fatura informada e paga no mês do ciclo', () => {
  it('a fatura da captura vai para o mês do fechamento do ciclo mostrado', async () => {
    const { store } = await createTestStore({
      now: TODAY,
      data: { cards: [card({ closingDay: 2, dueDay: 9 })] },
    });
    createMonthOverrideActions(store).setShownCardBill('card_nu', 800);
    const saved = store
      .getState()
      .data.monthOverrides.find((item) => item.type === OVERRIDE_TYPES.CARD_BILL_AMOUNT);
    expect(saved).toMatchObject({ monthKey: '2027-01', amount: 800 });
  });

  it('pagar a fatura de um ciclo grava no mês do fechamento e propaga para os itens dela', async () => {
    const nubank = card({ closingDay: 3, dueDay: 10 });
    const { store } = await createTestStore({
      now: TODAY,
      data: {
        cards: [nubank],
        fixedExpenses: [
          fixed({ id: 'fix_net', paymentMethod: 'cartao', card: 'card_nu', dueDay: 20 }),
        ],
        installments: [installment({ startMonth: '2026-12' })],
      },
    });
    const cycle = selectCardCycle(nubank, '2026-12', '2026-12-14');
    createMonthOverrideActions(store).setCardBillPaidForCycle('card_nu', cycle, true);
    const overrides = store.getState().data.monthOverrides;
    expect(isCardBillPaid(overrides, 'card_nu', cycle)).toBe(true);
    expect(overrides).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: OVERRIDE_TYPES.FIXED_EXPENSE_PAYMENT,
          itemId: 'fix_net',
          monthKey: '2026-12',
        }),
        expect.objectContaining({
          type: OVERRIDE_TYPES.INSTALLMENT_PAYMENT,
          itemId: 'inst_notebook',
          monthKey: '2027-01',
        }),
      ])
    );
  });
});

describe('hoje-2 e hoje-4: ritmo e mês futuro', () => {
  const monthView = (variableExpenses: ReturnType<typeof variable>[], monthKey: string) =>
    buildMonthView(
      {
        fixedExpenses: [],
        installments: [],
        revenues: [revenue({ baseAmount: 3100 })],
        variableExpenses,
        monthOverrides: [],
        today: '2026-12-14',
      },
      parseMonthKey(monthKey)
    );

  it('gasto com data futura entra na sobra, mas não no ritmo de hoje', () => {
    const view = monthView(
      [variable({ amount: 1500, date: '2026-12-30', paymentMethod: 'pix', card: null })],
      '2026-12'
    );
    const margin = selectMonthMargin({ monthView: view, monthKey: '2026-12', today: '2026-12-14' });
    expect(margin.V).toBe(1500);
    expect(margin.Vtoday).toBe(0);
    expect(margin.S).toBe(1600);
    expect(margin.status).toBe('ok');
  });

  it('mês futuro: o "por dia" desconta os gastos já lançados', () => {
    const view = monthView(
      [variable({ amount: 310, date: '2027-01-10', monthKey: '2027-01' })],
      '2027-01'
    );
    const margin = selectMonthMargin({ monthView: view, monthKey: '2027-01', today: '2026-12-14' });
    expect(margin.S).toBe(2790);
    expect(margin.Q).toBe(90);
  });
});
