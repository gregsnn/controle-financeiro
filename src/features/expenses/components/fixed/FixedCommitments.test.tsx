import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { card, fixed, TODAY } from '../../../../test/fixtures';
import { renderWithStore } from '../../../../test/renderWithStore';
import { FixedCommitments } from './FixedCommitments';

describe('FixedCommitments', () => {
  it('inclui cartões novos nas opções de pagamento do formulário', async () => {
    await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: { cards: [card({ id: 'amex', name: 'Amex' })] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar conta fixa' }));

    const paymentSelect = screen.getByLabelText('Forma de pagamento') as HTMLSelectElement;
    expect(Array.from(paymentSelect.options).map((option) => option.textContent)).toContain('Amex');
  });

  it('mostra o valor do mês (override) na linha', async () => {
    await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: {
        fixedExpenses: [fixed({ id: 'luz', name: 'Luz', amount: 100, dueDay: 10 })],
        monthOverrides: [
          { id: 'ovr-1', type: 'fixedExpense', itemId: 'luz', monthKey: '2026-12', amount: 50 },
        ],
      },
    });

    const group = screen.getByRole('region', { name: 'A pagar e a receber, 1' });
    expect(within(group).getByText('R$ 50,00')).toBeInTheDocument();
  });

  it('o círculo "Marcar como pago" vira "Pago"', async () => {
    await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: { fixedExpenses: [fixed()] },
    });

    const button = screen.getByRole('button', { name: 'Marcar como pago: Aluguel' });
    expect(button).not.toHaveAttribute('aria-pressed');
    fireEvent.click(button);
    // Paga sai de "A pagar" e vai para "Pagas e recebidas", recolhido (TELAS-24).
    expect(screen.getByRole('region', { name: 'Pagas e recebidas, 1' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'mostrar 1' }));
    expect(screen.getByRole('button', { name: 'Pago: Aluguel' })).toBeInTheDocument();
  });

  it('encerrar pede confirmação na interface e tira a fixa do mês', async () => {
    const { store } = await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: { fixedExpenses: [fixed()] },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Aluguel/ }));
    const sheet = screen.getByRole('dialog', { name: 'Aluguel' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Encerrar' }));
    const dialog = screen.getByRole('dialog', { name: 'Encerrar Aluguel?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Encerrar' }));

    expect(store.getState().data.fixedExpenses[0].endMonth).toBe('2026-11');
  });
});
