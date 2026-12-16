import { act, fireEvent, screen, within } from '@testing-library/react';
import { Profiler, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntriesScreen } from '../features/expenses';
import { InstallmentCommitments } from '../features/installments';
import { RevenueCommitments } from '../features/revenues';
import type { FinanceData } from '../shared/domain/types';
import { card, installment, revenue, TODAY, variable } from '../test/fixtures';
import { renderWithStore } from '../test/renderWithStore';
import App from './App';

const data: Partial<FinanceData> = {
  variableExpenses: [variable({ id: 'var_1', name: 'Mercado', amount: 100, date: '2026-12-02' })],
  revenues: [revenue({ baseAmount: 5000 })],
  installments: [installment({ card: 'outro', installmentValue: 300 })],
  cards: [card()],
};

function profiled(id: string, onRender: () => void, children: ReactNode) {
  return (
    <Profiler id={id} onRender={onRender}>
      {children}
    </Profiler>
  );
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('re-render por fatia do store', () => {
  it('editar um gasto não re-renderiza receitas e parcelas', async () => {
    const revenuesRender = vi.fn();
    const installmentsRender = vi.fn();
    const entriesRender = vi.fn();
    const { store } = await renderWithStore(
      <>
        {profiled('revenues', revenuesRender, <RevenueCommitments />)}
        {profiled('installments', installmentsRender, <InstallmentCommitments />)}
        {profiled('entries', entriesRender, <EntriesScreen />)}
      </>,
      { data, now: TODAY }
    );
    const before = {
      revenues: revenuesRender.mock.calls.length,
      installments: installmentsRender.mock.calls.length,
      entries: entriesRender.mock.calls.length,
    };

    act(() => store.actions.update('variableExpenses', 'var_1', { amount: 150 }));

    expect(revenuesRender).toHaveBeenCalledTimes(before.revenues);
    expect(installmentsRender).toHaveBeenCalledTimes(before.installments);
    expect(entriesRender.mock.calls.length).toBeGreaterThan(before.entries);
  });
});

describe('App ligado ao store', () => {
  it('abre em Hoje com o mês e a margem, sem gráfico acima da dobra', async () => {
    const { container } = await renderWithStore(<App />, { data, now: TODAY });

    expect(await screen.findByRole('heading', { name: 'dezembro de 2026' })).toBeInTheDocument();
    expect(
      screen.getByText(/^Pode gastar hoje$|^Hoje você passou do que podia gastar$/)
    ).toBeInTheDocument();
    expect(container.querySelector('canvas')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Precisa de atenção' })).toBeInTheDocument();
    expect(screen.getAllByText('Fecha em 6 dias').length).toBeGreaterThan(0);
  });

  it('navega pelos quatro destinos com aria-current e só a tela atual montada', async () => {
    await renderWithStore(<App />, { data, now: TODAY });
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Hoje',
      'Lançamentos',
      'Contas do mês',
      'Cartões',
    ]);
    expect(within(nav).getByRole('link', { name: 'Hoje' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(within(nav).getByRole('link', { name: 'Contas do mês' }));

    expect(window.location.hash).toBe('#/compromissos');
    expect(within(nav).getByRole('link', { name: 'Contas do mês' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(nav).getByRole('link', { name: 'Hoje' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', { name: 'Contas do mês' })).toBeInTheDocument();
    expect(
      screen.queryByText(/^Pode gastar hoje$|^Hoje você passou do que podia gastar$/)
    ).not.toBeInTheDocument();

    fireEvent.click(within(nav).getByRole('link', { name: 'Lançamentos' }));
    expect(screen.getByText('Mercado')).toBeInTheDocument();
  });

  it('troca de mês pelas setas de 44 px', async () => {
    await renderWithStore(<App />, { data, now: TODAY });
    fireEvent.click(await screen.findByRole('button', { name: 'Próximo mês' }));
    expect(screen.getByRole('heading', { name: 'janeiro de 2027' })).toBeInTheDocument();
    expect(screen.getByText('Previsão')).toBeInTheDocument();
  });

  it('a barra "Anotar gasto" e o Ctrl+K abrem a captura; salvar atualiza o Hoje', async () => {
    await renderWithStore(<App />, { data, now: TODAY });
    const bar = await screen.findByRole('button', { name: /Anotar gasto/ });
    bar.focus();
    fireEvent.click(bar);
    expect(screen.getByRole('dialog', { name: 'Anotar gasto' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bar).toHaveFocus();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByLabelText('O que você gastou');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'padaria 20 pix' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));
    });
    expect(screen.getByText(/^Salvo: Padaria, R\$\s20,00 no Pix$/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(bar).toHaveFocus();
  });

  it('apagar todos os dados pede confirmação na interface', async () => {
    const { store } = await renderWithStore(<App />, { data, now: TODAY });
    fireEvent.click(await screen.findByRole('button', { name: 'Mais opções' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apagar todos os dados' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar todos os dados?' });
    expect(store.getState().data.revenues).toHaveLength(1);
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar tudo' }));
    });
    expect(store.getState().data.revenues).toHaveLength(0);
    expect(await screen.findByText('Dados apagados.')).toBeInTheDocument();
  });

  it('o título do documento acompanha a rota', async () => {
    await renderWithStore(<App />, { now: TODAY, data });
    expect(document.title).toBe('Hoje · Controle Financeiro');
    act(() => {
      window.location.hash = '#/cartoes';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(document.title).toBe('Cartões · Controle Financeiro');
  });
});
