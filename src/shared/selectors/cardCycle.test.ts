import { describe, expect, it } from 'vitest';
import { OVERRIDE_TYPES } from '../domain/constants';
import type { CardBillItem, VariableExpense } from '../domain/types';
import {
  projectCardBill,
  selectCycleForMonth,
  selectOpenCycle,
  type CardBillData,
} from './cardCycle';

const NUBANK: CardBillItem = { id: 'card_nu', name: 'Nubank', closingDay: 20, dueDay: 27 };

function variable(id: string, date: string, amount: number, card = 'card_nu'): VariableExpense {
  return {
    id,
    name: id,
    amount,
    date,
    monthKey: date.slice(0, 7),
    category: 'outro',
    paymentMethod: 'cartao',
    card,
    paid: false,
    notes: '',
  };
}

const empty = (): CardBillData => ({
  fixedExpenses: [],
  variableExpenses: [],
  installments: [],
  monthOverrides: [],
});

describe('selectOpenCycle', () => {
  it('hoje antes do fechamento: ciclo termina no dia c deste mês', () => {
    expect(selectOpenCycle(NUBANK, '2026-12-14')).toEqual({
      start: '2026-11-21',
      end: '2026-12-20',
      closingDate: '2026-12-20',
      dueDate: '2026-12-27',
      needsClosingDay: false,
    });
  });

  it('no próprio dia c o ciclo atual ainda está aberto; em c+1 já é o próximo', () => {
    expect(selectOpenCycle(NUBANK, '2026-12-20').end).toBe('2026-12-20');
    const next = selectOpenCycle(NUBANK, '2026-12-21');
    expect(next.start).toBe('2026-12-21');
    expect(next.end).toBe('2027-01-20');
  });

  it('virada dez → jan com vencimento no mês seguinte ao fechamento', () => {
    const inter = { id: 'card_in', name: 'Inter', closingDay: 25, dueDay: 2 };
    expect(selectOpenCycle(inter, '2026-12-28')).toMatchObject({
      start: '2026-12-26',
      end: '2027-01-25',
      dueDate: '2027-02-02',
    });
    expect(selectOpenCycle(inter, '2026-12-14').dueDate).toBe('2027-01-02');
  });

  it('c = 31 em fevereiro fecha no último dia do mês', () => {
    const card = { id: 'c', name: 'C6', closingDay: 31, dueDay: 10 };
    expect(selectOpenCycle(card, '2027-02-10')).toMatchObject({
      start: '2027-02-01',
      end: '2027-02-28',
    });
    expect(selectOpenCycle(card, '2027-03-05')).toMatchObject({
      start: '2027-03-01',
      end: '2027-03-31',
    });
  });

  it('sem fechamento: mês-calendário e pede o dia', () => {
    const card = { id: 'card_sa', name: 'Santander', dueDay: 10 };
    expect(selectOpenCycle(card, '2026-12-14')).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
      closingDate: null,
      dueDate: '2027-01-10',
      needsClosingDay: true,
    });
  });

  it('ciclo de outro mês é o que fecha nele', () => {
    expect(selectCycleForMonth(NUBANK, '2027-02').end).toBe('2027-02-20');
  });
});

describe('projectCardBill', () => {
  it('compra no dia c entra no ciclo atual; no dia c+1, no próximo', () => {
    const data = {
      ...empty(),
      variableExpenses: [
        variable('no_dia', '2026-12-20', 100),
        variable('dia_seguinte', '2026-12-21', 50),
        variable('antes', '2026-11-20', 30),
        variable('outro_cartao', '2026-12-10', 70, 'card_in'),
      ],
    };
    const current = projectCardBill(NUBANK, selectOpenCycle(NUBANK, '2026-12-14'), data);
    expect(current.items.map((item) => item.id)).toEqual(['no_dia']);
    expect(current.launched).toBe(100);
    const next = projectCardBill(NUBANK, selectOpenCycle(NUBANK, '2026-12-21'), data);
    expect(next.items.map((item) => item.id)).toEqual(['dia_seguinte']);
  });

  it('soma fixas com vencimento no ciclo e parcelas do mês do fechamento; ignora excluídas', () => {
    const data: CardBillData = {
      ...empty(),
      variableExpenses: [
        variable('mercado', '2026-12-02', 230.1),
        { ...variable('apagada', '2026-12-03', 999), deletedAt: '2026-12-04T00:00:00Z' },
      ],
      fixedExpenses: [
        {
          id: 'streaming',
          name: 'Streaming',
          amount: 38.6,
          dueDay: 22,
          category: 'streaming',
          paymentMethod: 'cartao',
          card: 'card_nu',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
        {
          id: 'academia',
          name: 'Academia',
          amount: 99.9,
          dueDay: 5,
          category: 'outro',
          paymentMethod: 'cartao',
          card: 'card_nu',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      installments: [
        {
          id: 'notebook',
          name: 'Notebook',
          installmentValue: 350,
          totalInstallments: 10,
          currentInstallment: 1,
          card: 'card_nu',
          category: 'outro',
          startMonth: '2026-10',
          active: true,
          closedAt: null,
        },
      ],
    };
    const bill = projectCardBill(NUBANK, selectOpenCycle(NUBANK, '2026-12-14'), data);
    // Streaming vence 22/11 (dentro de 21/11–20/12); academia vence 05/12.
    expect(bill.items.map((item) => item.id).sort()).toEqual(
      ['academia', 'mercado', 'notebook', 'streaming'].sort()
    );
    expect(bill.launched).toBe(718.6);
    expect(bill.manual).toBeNull();
  });

  it('expõe o valor manual sem somá-lo ao lançado', () => {
    const data: CardBillData = {
      ...empty(),
      variableExpenses: [variable('uber', '2026-12-10', 27.9)],
      monthOverrides: [
        {
          id: 'ovr',
          type: OVERRIDE_TYPES.CARD_BILL_AMOUNT,
          itemId: 'card_nu',
          monthKey: '2026-12',
          amount: 1200,
        },
      ],
    };
    const bill = projectCardBill(NUBANK, selectOpenCycle(NUBANK, '2026-12-14'), data);
    expect(bill).toMatchObject({ launched: 27.9, manual: 1200 });
  });
});
