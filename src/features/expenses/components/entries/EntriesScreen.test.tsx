import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { card, TODAY, variable } from '../../../../test/fixtures';
import { renderWithStore } from '../../../../test/renderWithStore';
import { ToastHost } from '../../../../shared/ui/Toast';
import { EntriesScreen } from './EntriesScreen';

const data = {
  cards: [card()],
  variableExpenses: [
    variable(),
    variable({
      id: 'var_padaria',
      name: 'Padaria',
      amount: 18.5,
      paymentMethod: 'pix',
      card: null,
    }),
    variable({
      id: 'var_feira',
      name: 'Feira',
      amount: 86,
      date: '2026-12-13',
      paymentMethod: 'VR',
      card: null,
    }),
    variable({ id: 'var_mercado', name: 'Mercado', amount: 412.3, date: '2026-12-12' }),
  ],
};

describe('EntriesScreen', () => {
  it('agrupa por dia com total e rótulos Hoje/Ontem', async () => {
    await renderWithStore(<EntriesScreen />, { now: TODAY, data });

    expect(screen.getByText('4 gastos variáveis no mês, R$ 544,70')).toBeInTheDocument();
    const todayGroup = screen.getByRole('region', { name: 'Hoje, segunda 14' });
    expect(within(todayGroup).getByText('R$ 46,40')).toBeInTheDocument();
    expect(within(todayGroup).getByText('Nubank')).toBeInTheDocument();
    expect(within(todayGroup).getByText('Pix')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Ontem, domingo 13' })).toBeInTheDocument();
    // Meio desconhecido é preservado, não vira "Boleto".
    expect(screen.getByText('VR')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sábado, 12' })).toBeInTheDocument();
  });

  it('filtra por Pix e por Cartões', async () => {
    await renderWithStore(<EntriesScreen />, { now: TODAY, data });

    fireEvent.click(screen.getByRole('button', { name: 'Pix' }));
    expect(screen.getByRole('button', { name: 'Pix' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Padaria')).toBeInTheDocument();
    expect(screen.queryByText('Uber')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cartões' }));
    expect(screen.getByText('Uber')).toBeInTheDocument();
    expect(screen.queryByText('Padaria')).not.toBeInTheDocument();
  });

  it('Por categoria mostra a barra e abre a lista com os valores', async () => {
    await renderWithStore(<EntriesScreen />, { now: TODAY, data });

    const toggle = screen.getByRole('button', { name: /Gastos por categoria/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('img', { name: /Gastos do mês por categoria/ })).toBeInTheDocument();
  });

  it('excluir pede confirmação na linha e oferece Desfazer', async () => {
    const { store } = await renderWithStore(
      <>
        <EntriesScreen />
        <ToastHost />
      </>,
      { now: TODAY, data }
    );

    const row = screen.getByRole('button', { name: /Uber/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Excluir Uber, R$ 27,90?');
    fireEvent.click(screen.getByRole('button', { name: 'Manter' }));
    expect(store.getState().data.variableExpenses).toHaveLength(4);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(store.getState().data.variableExpenses).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Excluído.');

    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(store.getState().data.variableExpenses.map((item) => item.id)).toContain('var_uber');
  });

  it('lista vazia convida a anotar o primeiro gasto', async () => {
    await renderWithStore(<EntriesScreen />, { now: TODAY });
    expect(
      screen.getByText('Nenhum gasto em dezembro ainda. Anote o primeiro na barra abaixo.')
    ).toBeInTheDocument();
  });

  it('novo gasto pelo formulário guarda as preferências do último lançamento', async () => {
    const { store } = await renderWithStore(<EntriesScreen />, {
      now: TODAY,
      data: { cards: [card()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Novo gasto' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo gasto' });
    fireEvent.change(within(dialog).getByLabelText('Descrição'), { target: { value: 'Café' } });
    fireEvent.change(within(dialog).getByLabelText('Valor'), { target: { value: '8,50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar gasto' }));
    expect(store.getState().data.variableExpenses[0]).toMatchObject({ name: 'Café', amount: 8.5 });
  });
});
