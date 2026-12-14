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

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar fixa' }));

    const paymentSelect = screen.getByLabelText('Forma de pagamento') as HTMLSelectElement;
    expect(Array.from(paymentSelect.options).map((option) => option.textContent)).toContain('Amex');
  });

  it('soma o valor do mês (override) no total', async () => {
    await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: {
        fixedExpenses: [fixed({ id: 'luz', name: 'Luz', amount: 100, dueDay: 10 })],
        monthOverrides: [
          { id: 'ovr-1', type: 'fixedExpense', itemId: 'luz', monthKey: '2026-12', amount: 50 },
        ],
      },
    });

    expect(screen.getByText(/de 1 pagas/)).toHaveTextContent('R$ 50,00, 0 de 1 pagas');
  });

  it('"Marcar como pago" vira "Pago" com aria-pressed', async () => {
    await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: { fixedExpenses: [fixed()] },
    });

    const button = screen.getByRole('button', { name: 'Marcar Aluguel como pago' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent('Marcar como pago');
    fireEvent.click(button);
    const after = screen.getByRole('button', { name: 'Marcar Aluguel como pago' });
    expect(after).toHaveAttribute('aria-pressed', 'true');
    expect(after).toHaveTextContent('Pago');
  });

  it('encerrar pede confirmação na interface e tira a fixa do mês', async () => {
    const { store } = await renderWithStore(<FixedCommitments />, {
      now: TODAY,
      data: { fixedExpenses: [fixed()] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Aluguel/, expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    const dialog = screen.getByRole('dialog', { name: 'Encerrar Aluguel?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Encerrar' }));

    expect(store.getState().data.fixedExpenses[0].endMonth).toBe('2026-11');
  });
});
