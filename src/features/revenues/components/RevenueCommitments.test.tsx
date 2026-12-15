import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { revenue, TODAY } from '../../../test/fixtures';
import { renderWithStore } from '../../../test/renderWithStore';
import { RevenueCommitments } from './RevenueCommitments';

describe('RevenueCommitments', () => {
  it('cria receita com dia de recebimento e recorrência', async () => {
    const { store } = await renderWithStore(<RevenueCommitments />, { now: TODAY });

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar receita' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Freelance' } });
    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '1.200,00' } });
    fireEvent.change(screen.getByLabelText('Dia em que recebe'), { target: { value: '12' } });
    const dialog = screen.getByRole('dialog', { name: 'Nova receita' });
    expect(within(dialog).getByRole('radio', { name: 'Todo mês' })).toBeChecked();
    expect(within(dialog).getByText(/Entra todo mês no dia 12/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Só dezembro' }));
    expect(within(dialog).getByText('Entra só em dezembro, no dia 12.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar receita' }));

    expect(store.getState().data.revenues[0]).toMatchObject({
      name: 'Freelance',
      baseAmount: 1200,
      paymentDay: 12,
      recurring: false,
      startMonth: '2026-12',
    });
  });

  it('marca como recebido no mês', async () => {
    const { store } = await renderWithStore(<RevenueCommitments />, {
      now: TODAY,
      data: { revenues: [revenue({ paymentDay: 30 })] },
    });

    expect(screen.getByRole('region', { name: 'A receber, 1' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como recebido: Salário' }));
    expect(screen.getByRole('region', { name: 'Recebidas, 1' })).toBeInTheDocument();

    expect(store.getState().data.monthOverrides).toEqual([
      expect.objectContaining({ type: 'revenuePayment', itemId: 'rev_salario', paid: true }),
    ]);
  });

  it('abre o formulário de criação quando vem de "Adicionar receita"', async () => {
    await renderWithStore(<RevenueCommitments autoCreate />, { now: TODAY });

    expect(screen.getByRole('dialog', { name: 'Nova receita' })).toBeInTheDocument();
  });
});
