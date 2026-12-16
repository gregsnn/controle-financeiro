import { afterEach, describe, expect, it, vi } from 'vitest';
import { OVERRIDE_TYPES } from '../domain/constants';
import type { FixedExpense, MonthOverride, Revenue } from '../domain/types';
import { InMemoryFinanceRepository } from '../persistence/memory/inMemoryFinanceRepository';
import { createTestStore } from '../../test/renderWithStore';
import { createFinanceStore } from './financeStore';
import { selectMonthRevenues, selectMonthView } from './selectors';

const NOW = () => new Date(2026, 7, 15, 12);

const fixed: FixedExpense = {
  id: 'f1',
  name: 'Internet',
  amount: 120,
  dueDay: 5,
  category: 'telefone',
  paymentMethod: 'pix',
  active: true,
  startMonth: '2026-01',
  endMonth: null,
  notes: '',
};

const revenue = (id: string, baseAmount: number): Revenue => ({
  id,
  name: 'Salário',
  baseAmount,
  active: true,
  startMonth: '2026-01',
  endMonth: null,
  notes: '',
});

const overrides: MonthOverride[] = [
  { id: 'o1', type: 'fixedExpensePayment', itemId: 'f1', monthKey: '2026-07', paid: true },
  { id: 'o2', type: 'installmentPayment', itemId: 'i1', monthKey: '2026-07', paid: true },
  { id: 'o3', type: 'installmentPayment', itemId: 'i1', monthKey: '2026-08', paid: true },
];

async function setup() {
  return createTestStore({
    now: NOW,
    data: {
      fixedExpenses: [fixed],
      revenues: [revenue('r1', 5000), revenue('r2', 3000)],
      installments: [
        {
          id: 'i1',
          name: 'Notebook',
          totalInstallments: 10,
          currentInstallment: 1,
          installmentValue: 300,
          card: 'outro',
          category: 'outro',
          startMonth: '2026-03',
          active: true,
          closedAt: null,
        },
      ],
      monthOverrides: overrides,
    },
  });
}

describe('financeStore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('abre no mês corrente e changeMonth não persiste nada', async () => {
    const { store, repo } = await setup();
    const putMany = vi.spyOn(repo.fixedExpenses, 'putMany');
    expect(store.getState().viewMonth).toBe('2026-08');
    store.actions.changeMonth(-1);
    expect(store.getState().viewMonth).toBe('2026-07');
    await store.actions.flush();
    expect(putMany).not.toHaveBeenCalled();
  });

  it('ações são estáveis (mesma referência depois de mudanças)', async () => {
    const { store } = await setup();
    const { actions } = store;
    store.actions.add('variableExpenses', { name: 'Mercado', amount: 50 });
    expect(store.actions).toBe(actions);
  });

  it('add roda a factory uma vez e grava só o item novo, carimbado', async () => {
    const { store, repo } = await setup();
    const putMany = vi.spyOn(repo.variableExpenses, 'putMany');
    store.actions.add('variableExpenses', { name: 'Mercado', amount: 50 });
    const [created] = store.getState().data.variableExpenses;
    expect(created).toMatchObject({ name: 'Mercado', amount: 50, deletedAt: null });
    expect(created.id).toMatch(/^var_/);
    expect(created.updatedAt).toBe(NOW().toISOString());

    await store.actions.flush();
    expect(putMany).toHaveBeenCalledTimes(1);
    expect(putMany).toHaveBeenCalledWith([created]);
  });

  it('remover variável é exclusão lógica: some do store e grava deletedAt', async () => {
    const { store, repo } = await setup();
    store.actions.add('variableExpenses', { id: 'v1', name: 'Café', amount: 5 });
    store.actions.remove('variableExpenses', 'v1');
    expect(store.getState().data.variableExpenses).toEqual([]);
    await store.actions.flush();
    const [tombstone] = await repo.variableExpenses.list({ includeDeleted: true });
    expect(tombstone).toMatchObject({ id: 'v1', deletedAt: NOW().toISOString() });
  });

  it('restore devolve a variável excluída (Desfazer) e limpa deletedAt', async () => {
    const { store, repo } = await setup();
    store.actions.add('variableExpenses', { id: 'v1', name: 'Café', amount: 5 });
    const [created] = store.getState().data.variableExpenses;
    store.actions.remove('variableExpenses', 'v1');
    store.actions.restore('variableExpenses', created);
    expect(store.getState().data.variableExpenses).toMatchObject([{ id: 'v1', deletedAt: null }]);
    await store.actions.flush();
    const [saved] = await repo.variableExpenses.list({ includeDeleted: true });
    expect(saved).toMatchObject({ id: 'v1', deletedAt: null });
  });

  it('discard apaga logicamente qualquer entidade (desfazer captura de parcela)', async () => {
    const { store } = await setup();
    store.actions.discard('installments', 'i1');
    expect(store.getState().data.installments).toEqual([]);
    store.actions.discard('installments', 'nao_existe');
    expect(store.getState().data.installments).toEqual([]);
  });

  it('remover fixa/receita encerra no mês anterior ao visualizado (sem apagar histórico)', async () => {
    const { store } = await setup();
    store.actions.remove('fixedExpenses', 'f1');
    store.actions.remove('revenues', 'r1');
    const { data } = store.getState();
    expect(data.fixedExpenses[0].endMonth).toBe('2026-07');
    expect(data.revenues.find((item) => item.id === 'r1')?.endMonth).toBe('2026-07');
    expect(data.revenues.find((item) => item.id === 'r2')?.endMonth).toBeNull();
    expect(data.monthOverrides.some((override) => override.itemId === 'f1')).toBe(true);
  });

  it('encerrar não adianta um endMonth que já é menor', async () => {
    const { store } = await createTestStore({
      now: NOW,
      data: { fixedExpenses: [{ ...fixed, endMonth: '2026-05' }] },
    });
    store.actions.remove('fixedExpenses', 'f1');
    expect(store.getState().data.fixedExpenses[0].endMonth).toBe('2026-05');
  });

  it('remover parcela encerra e apaga só os pagamentos de meses depois do encerramento', async () => {
    const { store, repo } = await setup();
    store.actions.remove('installments', 'i1');
    const { data } = store.getState();
    expect(data.installments[0].closedAt).toBe('2026-07');
    // Julho continua visível (closedAt): o histórico de pagamento dele fica.
    expect(data.monthOverrides.map((override) => override.id)).toEqual(['o1', 'o2']);

    await store.actions.flush();
    const all = await repo.monthOverrides.list({ includeDeleted: true });
    expect(all.filter((override) => override.deletedAt).map((override) => override.id)).toEqual([
      'o3',
    ]);
  });

  it('refreshToday: depois da meia-noite atualiza hoje e acompanha o mês corrente', async () => {
    let current = new Date(2026, 7, 31, 23, 50);
    const { store } = await createTestStore({ now: () => current });
    expect(store.getState()).toMatchObject({ today: '2026-08-31', viewMonth: '2026-08' });

    current = new Date(2026, 8, 1, 0, 10);
    expect(store.actions.refreshToday()).toBe('2026-09-01');
    expect(store.getState()).toMatchObject({ today: '2026-09-01', viewMonth: '2026-09' });
  });

  it('refreshToday não tira a pessoa de um mês que ela escolheu ver', async () => {
    let current = new Date(2026, 7, 31, 23, 50);
    const { store } = await createTestStore({ now: () => current });
    store.actions.changeMonth(-2);
    current = new Date(2026, 8, 1, 0, 10);
    store.actions.refreshToday();
    expect(store.getState()).toMatchObject({ today: '2026-09-01', viewMonth: '2026-06' });
  });

  it('importBackup grava o pendente antes: se a importação falhar, a edição não se perde', async () => {
    const { store, repo } = await setup();
    vi.spyOn(repo, 'replaceAll').mockRejectedValueOnce(new Error('disco cheio'));
    store.actions.update('fixedExpenses', 'f1', { name: 'Fibra' });

    await expect(store.actions.importBackup(store.getState().data)).rejects.toThrow('disco cheio');
    const [saved] = await repo.fixedExpenses.list();
    expect(saved.name).toBe('Fibra');
  });

  it('reset grava o pendente antes: se apagar falhar, a edição não se perde', async () => {
    const { store, repo } = await setup();
    vi.spyOn(repo, 'clearAll').mockRejectedValueOnce(new Error('bloqueado'));
    store.actions.update('fixedExpenses', 'f1', { name: 'Fibra' });

    await expect(store.actions.reset()).rejects.toThrow('bloqueado');
    const [saved] = await repo.fixedExpenses.list();
    expect(saved.name).toBe('Fibra');
  });

  it('falha de gravação marca saveFailed e some quando volta a gravar', async () => {
    const { store, repo } = await setup();
    vi.spyOn(repo.fixedExpenses, 'putMany').mockRejectedValueOnce(new Error('quota'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    store.actions.update('fixedExpenses', 'f1', { name: 'Fibra' });
    await store.actions.flush();
    expect(store.getState().saveFailed).toBe(true);

    await store.actions.flush();
    expect(store.getState().saveFailed).toBe(false);
    expect((await repo.fixedExpenses.list())[0].name).toBe('Fibra');
  });

  it('remover item inexistente não muda nada', async () => {
    const { store } = await setup();
    const before = store.getState();
    store.actions.remove('fixedExpenses', 'nao-existe');
    expect(store.getState()).toBe(before);
  });

  it('upsert/clear de override: grava só campos do tipo e limpa com exclusão lógica', async () => {
    const { store, repo } = await setup();
    store.actions.upsertMonthOverride({
      type: OVERRIDE_TYPES.CARD_BILL_AMOUNT,
      itemId: 'c1',
      monthKey: '2026-08',
      amount: 300,
      paid: true,
    });
    const created = store.getState().data.monthOverrides.find((o) => o.itemId === 'c1');
    expect(created).toMatchObject({ amount: 300 });
    expect(created).not.toHaveProperty('paid');

    store.actions.clearMonthOverride({
      type: OVERRIDE_TYPES.CARD_BILL_AMOUNT,
      itemId: 'c1',
      monthKey: '2026-08',
    });
    expect(store.getState().data.monthOverrides.some((o) => o.itemId === 'c1')).toBe(false);
    await store.actions.flush();
    const [stored] = (await repo.monthOverrides.list({ includeDeleted: true })).filter(
      (o) => o.itemId === 'c1'
    );
    expect(stored.deletedAt).not.toBeNull();
  });

  it('setCardBills grava só cartões alterados e mantém a ordem da tela', async () => {
    const { store, repo } = await createTestStore({
      now: NOW,
      data: {
        cards: [
          { id: 'a', name: 'A', order: 0 },
          { id: 'b', name: 'B', order: 1 },
          { id: 'c', name: 'C', order: 2 },
        ],
      },
    });
    const putMany = vi.spyOn(repo.cards, 'putMany');
    store.actions.setCardBills([
      { id: 'a', name: 'A' },
      { id: 'c', name: 'C2' },
    ]);
    expect(store.getState().data.cards.map((card) => card.id)).toEqual(['a', 'c']);

    await store.actions.flush();
    const written = putMany.mock.calls.flat(2);
    expect(written.map((card) => [card.id, card.deletedAt !== null])).toEqual([
      ['c', false],
      ['b', true],
    ]);
  });

  it('ações antes da hidratação entram em fila e rodam depois', async () => {
    const repo = new InMemoryFinanceRepository();
    const store = createFinanceStore(repo, { now: NOW, writeDelayMs: 0 });
    store.actions.add('variableExpenses', { name: 'Cedo', amount: 1 });
    expect(store.getState().status).toBe('loading');
    expect(store.getState().data.variableExpenses).toEqual([]);

    await store.actions.hydrate();
    expect(store.getState().status).toBe('ready');
    expect(store.getState().data.variableExpenses.map((item) => item.name)).toEqual(['Cedo']);
  });

  it('erro na carga deixa status error e não grava nada', async () => {
    const repo = new InMemoryFinanceRepository();
    vi.spyOn(repo.fixedExpenses, 'list').mockRejectedValue(new Error('IDB quebrado'));
    const putMany = vi.spyOn(repo.variableExpenses, 'putMany');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = createFinanceStore(repo, { writeDelayMs: 0 });

    await store.actions.hydrate();
    store.actions.add('variableExpenses', { name: 'X', amount: 1 });
    await store.actions.flush();

    expect(store.getState().status).toBe('error');
    expect(putMany).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('reset volta a um estado vazio válido e as ações continuam funcionando', async () => {
    const { store } = await setup();
    await store.actions.reset();
    const { data } = store.getState();
    expect(data.fixedExpenses).toEqual([]);
    expect(data.meta.lastResetAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    store.actions.add('variableExpenses', { name: 'Mercado', amount: 50 });
    expect(store.getState().data.variableExpenses[0]).toMatchObject({ name: 'Mercado' });
  });

  it('seletores memoizados: editar despesa não recalcula receitas do mês', async () => {
    const { store } = await setup();
    const revenuesBefore = selectMonthRevenues(store.getState());
    const viewBefore = selectMonthView(store.getState());
    expect(selectMonthView(store.getState())).toBe(viewBefore);

    store.actions.add('variableExpenses', { name: 'Mercado', amount: 50 });
    expect(selectMonthRevenues(store.getState())).toBe(revenuesBefore);
    expect(selectMonthView(store.getState())).not.toBe(viewBefore);
  });
});
