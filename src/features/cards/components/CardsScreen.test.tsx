import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { card, installment, TODAY, variable } from '../../../test/fixtures';
import { renderWithStore } from '../../../test/renderWithStore';
import { CardsScreen } from './CardsScreen';

/** Abre a fatura do cartão (no celular, numa folha de baixo, TELAS-10). */
const openBill = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Ver a fatura do ${name}` }));
  return screen.getByRole('dialog', { name: `Fatura do ${name}` });
};

describe('CardsScreen', () => {
  it('mostra só o lançado no ciclo aberto, com fechamento e vencimento', async () => {
    await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: {
        // Cadastrado em dezembro: a fatura de novembro não é cobrada.
        cards: [card({ createdOn: '2026-12-01' })],
        installments: [installment()],
        variableExpenses: [
          variable(),
          variable({ id: 'var_proximo', name: 'Depois do fechamento', date: '2026-12-21' }),
        ],
      },
    });

    const nubank = screen.getByRole('article', { name: 'Nubank' });
    expect(within(nubank).getByText('Fatura aberta')).toBeInTheDocument();
    expect(within(nubank).getByText('R$ 377,90')).toBeInTheDocument();
    expect(within(nubank).getByText('Fecha em 6 dias')).toBeInTheDocument();
    expect(within(nubank).getByText('fecha dia 20 · vence dia 27')).toBeInTheDocument();
    const bill = openBill('Nubank');
    expect(within(bill).getByText('dia 20, em 6 dias')).toBeInTheDocument();
    expect(within(bill).getByText('dia 27')).toBeInTheDocument();
    expect(within(bill).getByText(/entram nesta fatura/)).toBeInTheDocument();
    expect(within(bill).queryByText(/mesmo ritmo/)).not.toBeInTheDocument();
  });

  it('fatura informada acima do lançado: a face mostra o informado e a barra do lançado', async () => {
    await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: {
        cards: [card({ createdOn: '2026-12-01' })],
        variableExpenses: [variable()],
        monthOverrides: [
          {
            id: 'ov',
            type: 'cardBillAmount',
            itemId: 'card_nu',
            monthKey: '2026-12',
            amount: 1000,
          },
        ],
      },
    });
    const nubank = screen.getByRole('article', { name: 'Nubank' });
    expect(within(nubank).getByText('Fatura aberta')).toBeInTheDocument();
    expect(within(nubank).getByText('R$ 1.000,00')).toBeInTheDocument();
    expect(
      within(nubank).getByRole('img', { name: /Lançado R\$\s.* de R\$\s1\.000,00 informados/ })
    ).toBeInTheDocument();
    expect(
      within(openBill('Nubank')).getByText(/Fatura informada: R\$\s1\.000,00/)
    ).toBeInTheDocument();
  });

  it('ordena da fatura mais urgente para a menos', async () => {
    await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: {
        cards: [
          card({ id: 'card_a', name: 'Santander', closingDay: 25, dueDay: 5 }),
          card({ id: 'card_b', name: 'Itaú', closingDay: 15, dueDay: 22 }),
        ],
      },
    });
    const names = screen
      .getAllByRole('article')
      .map((item) => item.getAttribute('aria-labelledby'));
    expect(names).toEqual(['card-card_b', 'card-card_a']);
  });

  it('sem fechamento: pede o dia e grava no cartão', async () => {
    const { store } = await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: { cards: [card({ id: 'card_sa', name: 'Santander', closingDay: null, dueDay: 10 })] },
    });

    const santander = screen.getByRole('article', { name: 'Santander' });
    expect(within(santander).getByText('Falta o dia de fechamento.')).toBeInTheDocument();
    fireEvent.click(within(santander).getByRole('button', { name: 'Informar fechamento' }));
    const input = within(santander).getByLabelText('Dia de fechamento do Santander');
    fireEvent.change(input, { target: { value: '40' } });
    fireEvent.click(within(santander).getByRole('button', { name: 'Salvar fechamento' }));
    expect(within(santander).getByText('Use um dia de 1 a 31.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.click(within(santander).getByRole('button', { name: 'Salvar fechamento' }));

    expect(store.getState().data.cards[0].closingDay).toBe(3);
    expect(within(openBill('Santander')).getByText('dia 10 de janeiro')).toBeInTheDocument();
  });

  it('gravar o fechamento de um cartão não grava a cor derivada nos outros', async () => {
    const { store } = await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: {
        cards: [card(), card({ id: 'card_sa', name: 'Santander', closingDay: null, dueDay: 10 })],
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
      data: { cards: [card({ createdOn: '2026-12-01' })], installments: [installment()] },
    });

    // Fatura ainda aberta (fecha dia 20): só marca depois de confirmar (DADOS-17).
    const bill = openBill('Nubank');
    fireEvent.click(within(bill).getByRole('button', { name: 'Paguei antes de fechar: Nubank' }));
    expect(store.getState().data.monthOverrides).toHaveLength(0);
    fireEvent.click(
      within(
        screen.getByRole('dialog', { name: 'A fatura do Nubank ainda está aberta' })
      ).getByRole('button', {
        name: /Marcar R\$\s350,00 como pagos/,
      })
    );

    const types = store.getState().data.monthOverrides.map((override) => override.type);
    expect(types).toEqual(expect.arrayContaining(['cardBillPayment', 'installmentPayment']));
  });
  it('cadastro com fatura: o valor aparece no cartão e não trava a exclusão', async () => {
    // Fecha dia 2: em 14/12 o ciclo aberto fecha em janeiro, não no mês visualizado.
    await renderWithStore(<CardsScreen />, { now: TODAY, data: { cards: [] } });

    fireEvent.click(screen.getAllByRole('button', { name: /Adicionar cartão/ })[0]);
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nome do cartão'), {
      target: { value: 'Nubank' },
    });
    fireEvent.change(within(dialog).getByLabelText('Valor da fatura no banco (opcional)'), {
      target: { value: '1500' },
    });
    fireEvent.change(within(dialog).getByLabelText('Dia de vencimento'), {
      target: { value: '9' },
    });
    fireEvent.change(within(dialog).getByLabelText('Dia de fechamento'), {
      target: { value: '2' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar cartão' }));
    // O app fica escondido do leitor de tela enquanto o diálogo está aberto (TELAS-26).
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const nubank = openBill('Nubank');
    expect(within(nubank).getByText(/Fatura informada: R\$\s1\.500,00/)).toBeInTheDocument();
    expect(within(nubank).getByLabelText('Valor da fatura no banco (opcional)')).toHaveValue(
      '1.500,00'
    );
    expect(within(nubank).getByRole('button', { name: 'Excluir cartão' })).toBeEnabled();
    expect(within(nubank).queryByText(/Não dá para excluir/)).not.toBeInTheDocument();
  });

  it('valor da fatura no banco digitado no cartão fica no ciclo exibido', async () => {
    const { store } = await renderWithStore(<CardsScreen />, {
      now: TODAY,
      data: { cards: [card({ closingDay: 2, dueDay: 9 })] },
    });

    const nubank = openBill('Nubank');
    const input = within(nubank).getByLabelText('Valor da fatura no banco (opcional)');
    fireEvent.change(input, { target: { value: '987,65' } });
    fireEvent.blur(input);

    expect(within(nubank).getByText(/Fatura informada: R\$\s987,65/)).toBeInTheDocument();
    const [override] = store.getState().data.monthOverrides;
    expect(override).toMatchObject({ type: 'cardBillAmount', monthKey: '2027-01', amount: 987.65 });
  });
});
