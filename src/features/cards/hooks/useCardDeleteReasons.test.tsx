import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCardDeleteReasons } from './useCardDeleteReasons';

describe('useCardDeleteReasons', () => {
  it('blocks card deletion when the card is used by variable expenses', () => {
    const { result } = renderHook(() =>
      useCardDeleteReasons({
        cardBills: [{ id: 'itau', name: 'Itau' }],
        fixedExpenses: [],
        installments: [],
        currentKey: '2026-05',
        variableExpenses: [
          {
            id: 'var-1',
            name: 'Mercado',
            amount: 120,
            date: '2026-05-10',
            monthKey: '2026-05',
            category: 'casa',
            paymentMethod: 'cartao',
            card: 'itau',
            paid: false,
            notes: '',
          },
        ],
      })
    );

    expect(result.current.itau).toBe('despesas variáveis');
  });

  it('bloqueia em qualquer mês: lançamento de dezembro visto de novembro', () => {
    const { result } = renderHook(() =>
      useCardDeleteReasons({
        cardBills: [
          { id: 'nubank', name: 'Nubank' },
          { id: 'inter', name: 'Inter' },
        ],
        fixedExpenses: [],
        variableExpenses: [],
        currentKey: '2026-12',
        installments: [
          {
            id: 'inst-1',
            name: 'Notebook',
            totalInstallments: 10,
            currentInstallment: 1,
            installmentValue: 350,
            card: 'nubank',
            category: 'outro',
            startMonth: '2027-01',
            active: true,
            closedAt: null,
          },
          {
            id: 'inst-2',
            name: 'Quitado',
            totalInstallments: 2,
            currentInstallment: 1,
            installmentValue: 10,
            card: 'inter',
            category: 'outro',
            startMonth: '2026-01',
            active: true,
            closedAt: null,
          },
        ],
      })
    );

    expect(result.current.nubank).toBe('parcelamentos');
    expect(result.current.inter).toBeUndefined();
  });
});
