import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { card, installment, TODAY } from '../../../test/fixtures';
import { renderWithStore } from '../../../test/renderWithStore';
import { InstallmentCommitments } from './InstallmentCommitments';

describe('InstallmentCommitments', () => {
  it('inclui cartões novos nas opções do formulário', async () => {
    await renderWithStore(<InstallmentCommitments />, {
      now: TODAY,
      data: { cards: [card({ id: 'amex', name: 'Amex' })] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar parcelamento' }));

    const cardSelect = screen.getByLabelText('Cartão') as HTMLSelectElement;
    expect(Array.from(cardSelect.options).map((option) => option.textContent)).toContain('Amex');
  });

  it('mostra a parcela do mês, o cartão e o total', async () => {
    await renderWithStore(<InstallmentCommitments />, {
      now: TODAY,
      data: { cards: [card()], installments: [installment()] },
    });

    expect(screen.getByText(/Nubank · 3 de 10/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Parcela 3 de 10' })).toBeInTheDocument();
    expect(screen.getAllByText('R$ 350,00').length).toBeGreaterThan(0);
  });

  it('parcela já quitada não aparece', async () => {
    await renderWithStore(<InstallmentCommitments />, {
      now: TODAY,
      data: { installments: [installment({ totalInstallments: 2 })] },
    });

    expect(screen.queryByText('Notebook')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhuma parcela vence neste mês.')).toBeInTheDocument();
  });
});
