import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { card, installment, TODAY, variable } from '../../../test/fixtures';
import { renderWithStore } from '../../../test/renderWithStore';
import { CardsScreen } from './CardsScreen';

describe('CardsScreen', () => {
  it('mostra só o lançado no ciclo aberto, com fechamento e vencimento', async () => {
    await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: {
        cards: [card()],
        installments: [installment()],
        variableExpenses: [
          variable(),
          variable({ id: 'var_proximo', name: 'Depois do fechamento', date: '2026-12-21' }),
        ],
      },
    });

    const nubank = screen.getByRole('article', { name: 'Nubank' });
    expect(within(nubank).getByText('Lançado até agora')).toBeInTheDocument();
    expect(within(nubank).getByText('R$ 377,90')).toBeInTheDocument();
    expect(within(nubank).getByText('dia 20, em 6 dias')).toBeInTheDocument();
    expect(within(nubank).getByText('dia 27')).toBeInTheDocument();
    expect(within(nubank).getByText(/dia 24 de 30/)).toBeInTheDocument();
    expect(within(nubank).queryByText(/mesmo ritmo/)).not.toBeInTheDocument();
  });

  it('sem fechamento: pede o dia e grava no cartão', async () => {
    const { store } = await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: { cards: [card({ id: 'card_sa', name: 'Santander', closingDay: null, dueDay: 10 })] },
    });

    const santander = screen.getByRole('article', { name: 'Santander' });
    expect(within(santander).getByText('Falta o dia de fechamento.')).toBeInTheDocument();
    expect(within(santander).getByText('dia 10 de janeiro')).toBeInTheDocument();
    fireEvent.click(within(santander).getByRole('button', { name: 'Informar fechamento' }));
    const input = within(santander).getByLabelText('Dia de fechamento do Santander');
    fireEvent.change(input, { target: { value: '40' } });
    fireEvent.click(within(santander).getByRole('button', { name: 'Salvar fechamento' }));
    expect(within(santander).getByText('Use um dia entre 1 e 31.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.click(within(santander).getByRole('button', { name: 'Salvar fechamento' }));

    expect(store.getState().data.cards[0].closingDay).toBe(3);
  });

  it('gravar o fechamento de um cartão não grava a cor derivada nos outros', async () => {
    const { store } = await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: {
        cards: [
          card(),
          card({ id: 'card_sa', name: 'Santander', closingDay: null, dueDay: 10 }),
        ],
      },
    });

    const santander = screen.getByRole('article', { name: 'Santander' });
    fireEvent.click(within(santander).getByRole('button', { name: 'Informar fechamento' }));
    fireEvent.change(within(santander).getByLabelText('Dia de fechamento do Santander'), {
      target: { value: '3' },
    });
    fireEvent.click(within(santander).getByRole('button', { name: 'Salvar fechamento' }));

    const [nubank, saved] = store.getState().data.cards;
    expect(saved.closingDay).toBe(3);
    expect(saved.color).toBeUndefined();
    expect(nubank.color).toBeUndefined();
  });

  it('marca a fatura como paga e propaga para as parcelas do cartão', async () => {
    const { store } = await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: { cards: [card()], installments: [installment()] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Marcar a fatura do Nubank como paga' }));

    const types = store.getState().data.monthOverrides.map((override) => override.type);
    expect(types).toEqual(expect.arrayContaining(['cardBillPayment', 'installmentPayment']));
  });
});
