import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { card, revenue, TODAY, variable } from '../../../test/fixtures';
import { StoreProvider } from '../../../shared/state/StoreProvider';
import { createTestStore, renderWithStore } from '../../../test/renderWithStore';
import { CaptureSheet } from './CaptureSheet';

const data = { revenues: [revenue({ baseAmount: 3100 })], cards: [card()] };

function useMemoryStorage() {
  const items = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
      clear: () => items.clear(),
    },
  });
}

const renderSheet = (extra: Partial<typeof data> & Record<string, unknown> = {}) =>
  renderWithStore(<CaptureSheet open onClose={vi.fn()} />, {
    now: TODAY,
    data: { ...data, ...extra },
  });

const type = (text: string) =>
  fireEvent.change(screen.getByLabelText('O que você gastou'), { target: { value: text } });

describe('CaptureSheet', () => {
  beforeEach(useMemoryStorage);

  it('abre com o campo focado e mostra os campos entendidos, os duvidosos com "Confira"', async () => {
    await renderSheet();

    expect(screen.getByRole('dialog', { name: 'Anotar gasto' })).toBeInTheDocument();
    expect(screen.getByLabelText('O que você gastou')).toHaveFocus();

    type('mercado 230 nubank 3x');
    expect(screen.getByText('Entendi assim (toque para mudar)')).toBeInTheDocument();
    const parsed = screen.getByRole('group', { name: 'Campos entendidos' });
    expect(within(parsed).getByRole('button', { name: /O quê:\s*Mercado/ })).toBeInTheDocument();
    expect(
      within(parsed).getByRole('button', { name: /Valor:\s*R\$\s230,00/ })
    ).toBeInTheDocument();
    expect(
      within(parsed).getByRole('button', { name: /Cartão:\s*Nubank, crédito/ })
    ).toBeInTheDocument();
    const parcelas = within(parsed).getByRole('button', { name: /Parcelas/ });
    expect(parcelas).toHaveClass('doubt');
    expect(parcelas).toHaveTextContent(/3x de R\$\s76,67\s*confira/);
    expect(screen.getByText(/Parcelas: A 1ª entra em dezembro/)).toBeInTheDocument();
    expect(
      within(parsed).getByRole('button', { name: /Dia:\s*Hoje, 14 de dezembro/ })
    ).toBeInTheDocument();
  });

  it('aberto depois da meia-noite, "hoje" é o dia novo (não o da abertura do app)', async () => {
    let current = new Date(2026, 11, 14, 23, 50);
    const { store } = await createTestStore({ now: () => current, data });
    current = new Date(2026, 11, 15, 0, 10);
    render(
      <StoreProvider store={store}>
        <CaptureSheet open onClose={vi.fn()} />
      </StoreProvider>
    );

    type('padaria 12');
    const parsed = screen.getByRole('group', { name: 'Campos entendidos' });
    expect(
      within(parsed).getByRole('button', { name: /Dia:\s*Hoje, 15 de dezembro/ })
    ).toBeInTheDocument();
  });

  it('salva, mostra o impacto no mês e desfaz', async () => {
    const { store } = await renderSheet();

    type('mercado 230 nubank 3x');
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));

    expect(
      await screen.findByText(/^Salvo: Mercado, R\$\s230,00 em 3x no Nubank$/)
    ).toBeInTheDocument();
    expect(store.getState().data.installments).toHaveLength(1);
    expect(screen.getByText(/^Sobra do mês: R\$\s3\.023,33$/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Antes: sobra de R\$\s3\.100,00 e R\$\s182,35 por dia a partir de amanhã\. Só a parcela de R\$\s76,67 pesa em dezembro\./
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(store.getState().data.installments).toHaveLength(0);
    expect(screen.getByLabelText('O que você gastou')).toHaveValue('mercado 230 nubank 3x');
    expect(screen.getByText('Desfeito. O texto voltou para você corrigir.')).toBeInTheDocument();
  });

  it('gasto sem data entra hoje; avisa quando o mês piora; "Anotar outro" limpa o campo', async () => {
    const { store } = await renderSheet({
      variableExpenses: [variable({ amount: 1000, card: null, paymentMethod: 'pix' })],
    });

    type('jantar 500 pix');
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));

    expect(await screen.findByText(/^Salvo: Jantar, R\$\s500,00 no Pix$/)).toBeInTheDocument();
    const saved = store.getState().data.variableExpenses.find((item) => item.name !== 'Uber');
    expect(saved).toMatchObject({ amount: 500, date: '2026-12-14', monthKey: '2026-12' });
    // A região de status do diálogo já existia vazia e recebe o resumo (WCAG 4.1.3).
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Salvo: Jantar, R\$\s500,00 no Pix\. .*Seu mês passou de No ritmo para Apertando\.$/
    );
    expect(screen.getByText(/Você está R\$\s100,00 acima do previsto até hoje/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Anotar outro' }));
    expect(screen.getByLabelText('O que você gastou')).toHaveValue('');
  });

  it('sem valor: explica como escrever e não salva', async () => {
    const { store } = await renderSheet();

    type('mercado');
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Falta o valor. Escreva algo como "mercado 230".'
    );
    expect(store.getState().data.variableExpenses).toHaveLength(0);
  });

  it('frase ambígua vai para a conferência completa em vez de salvar', async () => {
    // Com um cartão só, "cartão" é ele; com dois, a pessoa escolhe.
    const { store } = await renderSheet({
      cards: [card(), card({ id: 'card_sa', name: 'Santander' })],
    });

    type('cartao 200');
    fireEvent.click(screen.getByRole('button', { name: /salvar/i }));

    expect(await screen.findByRole('dialog', { name: 'Conferir lançamento' })).toBeInTheDocument();
    expect(store.getState().data.variableExpenses).toHaveLength(0);
  });

  it('tocar num campo abre a conferência; salvar ali também mostra o impacto', async () => {
    await renderSheet();

    type('padaria 20 pix');
    fireEvent.click(screen.getByRole('button', { name: /O quê/ }));
    const review = await screen.findByRole('dialog', { name: 'Conferir lançamento' });
    fireEvent.click(within(review).getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(screen.getByText(/^Salvo: Padaria, R\$\s20,00 no Pix$/)).toBeInTheDocument()
    );
  });

  it('oferece repetir os gastos recentes quando o campo está vazio', async () => {
    await renderSheet();

    type('padaria 20 pix');
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Anotar outro' }));

    fireEvent.click(screen.getByRole('button', { name: /Repetir Padaria/ }));
    expect(screen.getByLabelText('O que você gastou')).toHaveValue('Padaria 20,00 pix');
  });
});
