import { act, fireEvent, screen } from '@testing-library/react';
import { Profiler, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ExpensesTab } from '../features/expenses';
import { InstallmentsTab } from '../features/installments';
import { RevenuesTab } from '../features/revenues';
import type { FinanceData } from '../shared/domain/types';
import { renderWithStore } from '../test/renderWithStore';
import App from './App';

const MONTH = '2026-12';
const NOW = () => new Date(2026, 11, 14, 12);

const data: Partial<FinanceData> = {
  variableExpenses: [
    {
      id: 'var_1',
      name: 'Mercado',
      amount: 100,
      date: `${MONTH}-02`,
      monthKey: MONTH,
      category: 'outro',
      paymentMethod: 'pix',
      card: null,
      paid: true,
      notes: '',
    },
  ],
  revenues: [
    {
      id: 'rev_1',
      name: 'Salário',
      baseAmount: 5000,
      active: true,
      startMonth: '2026-01',
      endMonth: null,
      notes: '',
    },
  ],
  installments: [
    {
      id: 'inst_1',
      name: 'Notebook',
      totalInstallments: 10,
      currentInstallment: 1,
      installmentValue: 300,
      card: 'outro',
      category: 'outro',
      startMonth: '2026-10',
      active: true,
      closedAt: null,
    },
  ],
};

function profiled(id: string, onRender: () => void, children: ReactNode) {
  return (
    <Profiler id={id} onRender={onRender}>
      {children}
    </Profiler>
  );
}

describe('re-render por fatia do store', () => {
  it('editar uma despesa não re-renderiza as abas de receitas e parcelas', async () => {
    const revenuesRender = vi.fn();
    const installmentsRender = vi.fn();
    const expensesRender = vi.fn();
    const { store } = await renderWithStore(
      <>
        {profiled('revenues', revenuesRender, <RevenuesTab />)}
        {profiled('installments', installmentsRender, <InstallmentsTab />)}
        {profiled('expenses', expensesRender, <ExpensesTab />)}
      </>,
      { data, now: NOW }
    );
    const before = {
      revenues: revenuesRender.mock.calls.length,
      installments: installmentsRender.mock.calls.length,
      expenses: expensesRender.mock.calls.length,
    };

    act(() => store.actions.update('variableExpenses', 'var_1', { amount: 150 }));

    expect(revenuesRender).toHaveBeenCalledTimes(before.revenues);
    expect(installmentsRender).toHaveBeenCalledTimes(before.installments);
    expect(expensesRender.mock.calls.length).toBeGreaterThan(before.expenses);
  });

  it('editar uma receita não re-renderiza a aba de despesas', async () => {
    const expensesRender = vi.fn();
    const { store } = await renderWithStore(profiled('expenses', expensesRender, <ExpensesTab />), {
      data,
      now: NOW,
    });
    const before = expensesRender.mock.calls.length;

    act(() => store.actions.update('revenues', 'rev_1', { name: 'Salário novo' }));

    expect(expensesRender).toHaveBeenCalledTimes(before);
  });
});

describe('App ligado ao store', () => {
  it('mostra o mês, troca de aba e só a aba ativa fica montada', async () => {
    await renderWithStore(<App />, { data, now: NOW });

    expect(await screen.findByText('Dezembro De 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'tabs.receitas' }));
    expect((await screen.findAllByText('Salário')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Notebook')).not.toBeInTheDocument();
  });
});
