import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverflowMenu } from '../app/components/OverflowMenu';
import {
  fixedEditChanges,
  overridesToMove,
  planFixedEdit,
} from '../features/expenses/components/fixed/fixedEdit';
import { isDateInRange } from '../features/expenses/components/variable/variableExpenseForm';
import { installmentNumberInMonth } from '../features/installments/components/installmentFormHelpers';
import { moneyProblem, parseMoneyInput } from '../shared/lib/format/moneyInput';
import { InMemoryFinanceRepository } from '../shared/persistence/memory/inMemoryFinanceRepository';
import { createWriteQueue, WRITE_JOURNAL_KEY } from '../shared/state/writeQueue';
import { canEraseCommitment, createUndoableRemoval } from '../shared/state/useUndoableRemoval';
import { createTestStore } from './renderWithStore';
import { findExistingCommitment } from '../features/capture/engine/existingMatcher';
import {
  executeCaptureDraft,
  type CaptureExecutorActions,
} from '../features/capture/engine/executor';
import { parseCaptureInput } from '../features/capture/engine/parser';
import { rememberCaptureDraft } from '../features/capture/engine/preferences';
import type { CaptureContext } from '../features/capture/engine/types';
import { deriveDraft } from '../features/capture/components/captureSession';
import { toExistingDraft } from '../features/capture/components/captureView';
import { ALLOWED_PAYMENT_METHODS } from '../shared/domain/constants';
import { validateBackup, NOT_A_BACKUP } from '../shared/persistence/backup/backupValidation';
import { buildExportData } from '../shared/persistence/backup/exportData';
import { emptyFinanceData } from '../shared/persistence/schema';
import { CATEGORIES } from '../shared/ui/constants';
import { card, fixed, installment, revenue, TODAY, variable } from './fixtures';
import { renderWithStore } from './renderWithStore';
import type { Card } from '../shared/domain/types';
import { CardsScreen } from '../features/cards';
import { createCard } from '../features/cards/components/cardForm';
import { FixedCommitments } from '../features/expenses';
import { TodayScreen } from '../features/today';
import { selectUpcoming } from '../features/today/components/upcoming';
import { savedText } from '../features/capture/components/captureView';
import {
  planRevenueEdit,
  revenueOverridesToMove,
} from '../features/revenues/components/revenueEdit';
import { effectiveDay } from '../shared/lib/dates';
import {
  billStatus,
  projectCardBill,
  selectCycleForMonth,
  selectEarlierBills,
  selectOpenCycle,
  type CardBillData,
} from '../shared/selectors/cardCycle';
import { selectCardProjections, type CardProjection } from '../shared/state/selectors';
import { planInstallmentSettle } from '../shared/state/useUndoableRemoval';
import { billLabel, faceModel } from '../shared/ui/cardFace/faceModel';

/** Regressões do teste completo de 15/12/2026 (correções, etapa 1). */

const context: CaptureContext = {
  currentMonthKey: '2026-12',
  today: '2026-12-15',
  cards: [
    { id: 'nubank', name: 'Nubank', dueDay: 27, closingDay: 20 },
    { id: 'santander', name: 'Santander', dueDay: 10, closingDay: 3 },
  ],
  categories: CATEGORIES,
  paymentMethods: [...ALLOWED_PAYMENT_METHODS],
  paymentTargets: [
    { id: 'rev_salario', label: 'Salário', type: 'revenue', amount: 7500, done: true },
    { id: 'rev_freela', label: 'Freela site', type: 'revenue', amount: 1200, done: false },
    { id: 'fix_netflix', label: 'Netflix', type: 'fixedExpense', amount: 39.9, done: false },
  ],
};

function memoryStorage() {
  let value: string | null = null;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
  };
}

function recordingActions() {
  const calls: Array<[string, ...unknown[]]> = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };
  const actions: CaptureExecutorActions = {
    addVariableExpense: record('addVariableExpense'),
    addFixedExpense: record('addFixedExpense'),
    addInstallment: record('addInstallment'),
    addRevenue: record('addRevenue'),
    setMonthCardBill: record('setMonthCardBill'),
    setCardBillPaid: record('setCardBillPaid'),
    setFixedExpensePaid: record('setFixedExpensePaid'),
    setInstallmentPaid: record('setInstallmentPaid'),
    setRevenueReceived: record('setRevenueReceived'),
    setRevenueMonthAmount: record('setRevenueMonthAmount'),
    setFixedExpenseMonthAmount: record('setFixedExpenseMonthAmount'),
  };
  return { calls, actions };
}

describe('DADOS-03: importar só backup válido', () => {
  it('recusa um JSON que não é backup (nada é substituído)', () => {
    const result = validateBackup({ nome: 'lista de compras', itens: [1, 2] });
    expect(result).toEqual({ ok: false, errors: [NOT_A_BACKUP] });
    expect(validateBackup({ data: { settings: { theme: 'dark' } } }).ok).toBe(false);
  });

  it('aceita backup do app e devolve o resumo do que ele contém', () => {
    const data = {
      ...emptyFinanceData(),
      variableExpenses: [variable(), variable({ id: 'v2' })],
      fixedExpenses: [fixed()],
      revenues: [revenue()],
      cards: [card()],
    };
    const result = validateBackup(buildExportData(data, '2026-12-15T15:00:00.000Z'));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.summary).toEqual({
        exportedAt: '2026-12-15T15:00:00.000Z',
        variableExpenses: 2,
        fixedExpenses: 1,
        revenues: 1,
        installments: 0,
        cards: 1,
      });
    }
  });

  it('backup vazio do app continua aceito (tabelas presentes, vazias)', () => {
    const result = validateBackup(buildExportData(emptyFinanceData()));
    expect(result.ok).toBe(true);
  });
});

describe('DADOS-01: forma de pagamento escrita vence a aprendida', () => {
  it('pix → nubank → débito grava cada um como foi escrito', async () => {
    const storage = memoryStorage();
    const steps = ['café 8,50 pix', 'uber 23 nubank', 'farmácia 45,90 débito'];
    const saved: Array<Record<string, unknown>> = [];
    for (const text of steps) {
      // As preferências salvas valem para a próxima frase (como no app).
      const prefs = JSON.parse(storage.getItem() ?? 'null');
      if (prefs)
        window.localStorage.setItem('ledger.capture.preferences.v1', JSON.stringify(prefs));
      const draft = parseCaptureInput(text, context).draft;
      const { calls, actions } = recordingActions();
      await executeCaptureDraft(
        draft,
        { currentMonthKey: '2026-12', cards: context.cards },
        actions
      );
      saved.push(calls[0][1] as Record<string, unknown>);
      rememberCaptureDraft(draft, storage);
    }
    window.localStorage.removeItem('ledger.capture.preferences.v1');
    expect(saved.map((item) => [item.paymentMethod, item.card])).toEqual([
      ['pix', null],
      ['cartao', 'nubank'],
      ['debito', null],
    ]);
  });

  it('Pix escrito com um cartão no texto não guarda cartão escondido', async () => {
    const draft = parseCaptureInput('mercado 50 pix nubank', context).draft;
    const { calls, actions } = recordingActions();
    await executeCaptureDraft(draft, { currentMonthKey: '2026-12', cards: context.cards }, actions);
    expect(calls[0][1]).toEqual(expect.objectContaining({ paymentMethod: 'pix', card: null }));
  });
});

describe('DADOS-02: Anotar não duplica receita ou fixa que já existe', () => {
  it.each([
    ['salário 7500 dia 5', 'rev_salario'],
    ['recebi 1200 do freela', 'rev_freela'],
    ['netflix 39,90 todo mês dia 10', 'fix_netflix'],
  ])('"%s" reconhece o item existente', (text, id) => {
    const draft = deriveDraft(text, context);
    expect(draft && findExistingCommitment(draft, context)?.id).toBe(id);
  });

  it('o padrão é marcar como recebida, sem criar outra receita', async () => {
    const base = deriveDraft('recebi 1200 do freela', context)!;
    const target = findExistingCommitment(base, context)!;
    const { calls, actions } = recordingActions();
    await executeCaptureDraft(toExistingDraft(base, target, 'mark'), context, actions);
    expect(calls).toEqual([['setRevenueReceived', 'rev_freela', true]]);
  });

  it('valor diferente pode valer só neste mês; "criar outra" ainda cria', async () => {
    const base = deriveDraft('salário 8000', context)!;
    const target = findExistingCommitment(base, context)!;
    const month = recordingActions();
    await executeCaptureDraft(toExistingDraft(base, target, 'month'), context, month.actions);
    expect(month.calls).toEqual([
      ['setRevenueMonthAmount', 'rev_salario', 8000],
      ['setRevenueReceived', 'rev_salario', true],
    ]);
    const create = recordingActions();
    await executeCaptureDraft(toExistingDraft(base, target, 'create'), context, create.actions);
    expect(create.calls[0][0]).toBe('addRevenue');
  });

  it('nome diferente não é confundido', () => {
    const draft = deriveDraft('recebi 300 do joao', context)!;
    expect(findExistingCommitment(draft, context)).toBeNull();
  });
});

describe('DADOS-12: campo Valor lê como o Anotar gasto (sem modo centavos)', () => {
  it.each([
    ['7500', 7500],
    ['7.500', 7500],
    ['7.500,00', 7500],
    ['10,5', 10.5],
    ['10.50', 10.5],
    ['1.234,56', 1234.56],
    ['50', 50],
  ])('"%s" vale %s', (typed, expected) => {
    expect(parseMoneyInput(typed, { allowZero: false })).toBe(expected);
  });

  it('negativo é recusado com motivo, não vira positivo em silêncio', () => {
    expect(parseMoneyInput('-50')).toBeNull();
    expect(moneyProblem('-50')).toBe('negative');
  });
});

describe('DADOS-35: limite de valor', () => {
  it('acima de R$ 1.000.000,00 é recusado com motivo', () => {
    expect(parseMoneyInput('99999999999999')).toBeNull();
    expect(moneyProblem('99999999999999')).toBe('tooLarge');
    expect(parseMoneyInput('1.000.000,00')).toBe(1_000_000);
  });
});

describe('DADOS-40: data do gasto', () => {
  it('ano fora da faixa razoável é recusado; perto de hoje vale', () => {
    expect(isDateInRange('2099-12-31', '2026-12-15')).toBe(false);
    expect(isDateInRange('1999-05-01', '2026-12-15')).toBe(false);
    expect(isDateInRange('2027-01-10', '2026-12-15')).toBe(true);
    expect(isDateInRange('2020-03-01', '2026-12-15')).toBe(true);
  });
});

describe('DADOS-15: total de parcelas não pode ficar abaixo da parcela atual', () => {
  it('Notebook 10x desde out/2026 está na 3ª parcela em dezembro', () => {
    expect(installmentNumberInMonth(1, '2026-10', '2026-12')).toBe(3);
    expect(installmentNumberInMonth(3, '2026-12', '2026-12')).toBe(3);
    expect(installmentNumberInMonth(1, '2027-01', '2026-12')).toBeNull();
  });
});

describe('DADOS-14: editar valor de fixa não reescreve meses passados', () => {
  const aluguel = fixed({ updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null });
  const fields = {
    name: 'Aluguel',
    amount: 1800,
    dueDay: 5,
    startMonth: '2026-01',
    paymentMethod: 'boleto',
    card: null,
    category: 'aluguel',
  };

  it('daqui em diante: encerra a regra antiga no mês anterior e cria a nova', () => {
    const plan = planFixedEdit(aluguel, fields, '2026-12', 'forward', 'fixed_new');
    expect(plan.kind).toBe('split');
    if (plan.kind !== 'split') return;
    expect(plan.closeOld).toEqual({ endMonth: '2026-11' });
    expect(plan.next).toEqual(
      expect.objectContaining({ id: 'fixed_new', amount: 1800, startMonth: '2026-12' })
    );
    expect(plan.next.updatedAt).toBeUndefined();
  });

  it('só este mês: vira o valor do mês, a regra continua com o valor de sempre', () => {
    const plan = planFixedEdit(aluguel, fields, '2026-12', 'month', 'fixed_new');
    expect(plan).toEqual({
      kind: 'monthOnly',
      patch: { name: 'Aluguel', category: 'aluguel' },
      amount: 1800,
    });
  });

  it('mudar o dia não deixa escolher "só este mês"', () => {
    const changes = fixedEditChanges(aluguel, { ...fields, amount: 1650, dueDay: 7 });
    expect(changes).toEqual({ amount: false, schedule: true, any: true });
    const plan = planFixedEdit(aluguel, { ...fields, dueDay: 7 }, '2026-12', 'month', 'x');
    expect(plan.kind).toBe('split');
  });

  it('pelo store: novembro continua com R$ 1.650 e o pagamento de dezembro passa junto', async () => {
    const { store } = await createTestStore({
      now: TODAY,
      data: {
        fixedExpenses: [fixed()],
        monthOverrides: [
          {
            id: 'ov_paid',
            type: 'fixedExpensePayment',
            itemId: 'fix_aluguel',
            monthKey: '2026-12',
            paid: true,
          },
        ],
      },
    });
    const raw = store.getState().data.fixedExpenses[0];
    const plan = planFixedEdit(raw, fields, '2026-12', 'forward', 'fixed_new');
    if (plan.kind !== 'split') throw new Error('esperava split');
    store.actions.update('fixedExpenses', raw.id, plan.closeOld);
    store.actions.add('fixedExpenses', plan.next);
    const { move, drop } = overridesToMove(store.getState().data.monthOverrides, raw.id, '2026-12');
    move.forEach((item) =>
      store.actions.upsertMonthOverride({ ...item, itemId: plan.next.id, paid: item.paid })
    );
    drop.forEach((item) => store.actions.clearMonthOverride({ ...item, itemId: raw.id }));

    const { buildMonthView } = await import('../shared/selectors/buildMonth');
    const { parseMonthKey } = await import('../shared/lib/dates');
    const data = store.getState().data;
    const nov = buildMonthView(data, parseMonthKey('2026-11'));
    const dec = buildMonthView(data, parseMonthKey('2026-12'));
    expect(nov.fixedExpenses.map((item) => item.amount)).toEqual([1650]);
    expect(dec.fixedExpenses.map((item) => [item.amount, item.paid])).toEqual([[1800, true]]);
  });
});

describe('DADOS-18: encerrar e excluir com Desfazer', () => {
  it('encerrar fixa e desfazer devolve como estava', async () => {
    const { store } = await createTestStore({ now: TODAY, data: { fixedExpenses: [fixed()] } });
    const removal = createUndoableRemoval(store);
    const undo = removal.close('fixedExpenses', 'fix_aluguel');
    expect(store.getState().data.fixedExpenses[0].endMonth).toBe('2026-11');
    undo();
    expect(store.getState().data.fixedExpenses[0].endMonth).toBeNull();
  });

  it('encerrar parcela apaga pagamentos futuros; desfazer devolve os pagamentos', async () => {
    const { store } = await createTestStore({
      now: TODAY,
      data: {
        installments: [installment()],
        monthOverrides: [
          {
            id: 'ov_inst',
            type: 'installmentPayment',
            itemId: 'inst_notebook',
            monthKey: '2026-12',
            paid: true,
          },
        ],
      },
    });
    const undo = createUndoableRemoval(store).close('installments', 'inst_notebook');
    expect(store.getState().data.monthOverrides).toHaveLength(0);
    undo();
    expect(store.getState().data.installments[0].closedAt).toBeNull();
    expect(store.getState().data.monthOverrides.map((item) => item.id)).toEqual(['ov_inst']);
  });

  it('cadastro recente pode ser excluído de vez (e desfeito); antigo não', async () => {
    const { store } = await createTestStore({
      now: TODAY,
      data: { revenues: [revenue(), revenue({ id: 'rev_dup', startMonth: '2026-12' })] },
    });
    expect(canEraseCommitment(revenue(), '2026-12-15')).toBe(false);
    expect(canEraseCommitment({ id: 'rev_dup', startMonth: '2026-12' }, '2026-12-15')).toBe(true);
    const created = `rev_${new Date(2026, 11, 15).getTime().toString(36)}_abc1234`;
    expect(canEraseCommitment({ id: created, startMonth: '2026-01' }, '2026-12-15')).toBe(true);

    const undo = createUndoableRemoval(store).erase('revenues', 'rev_dup');
    expect(store.getState().data.revenues.map((item) => item.id)).toEqual(['rev_salario']);
    undo();
    expect(
      store
        .getState()
        .data.revenues.map((item) => item.id)
        .sort()
    ).toEqual(['rev_dup', 'rev_salario']);
  });
});

describe('DADOS-13: recarregar logo depois de salvar não perde o lançamento', () => {
  afterEach(() => window.localStorage.removeItem(WRITE_JOURNAL_KEY));

  it('o pendente vai para o diário no pagehide e volta ao banco na próxima carga', async () => {
    const repo = new InMemoryFinanceRepository();
    // Banco que nunca termina de gravar: a página "fecha" antes.
    vi.spyOn(repo.variableExpenses, 'putMany').mockImplementationOnce(
      () => new Promise<void>(() => {})
    );
    const queue = createWriteQueue(repo, 250, 5000, { journalStorage: window.localStorage });
    const item = {
      ...variable({ id: 'var_f5' }),
      updatedAt: '2026-12-15T12:00:00.000Z',
      deletedAt: null,
    };
    queue.put('variableExpenses', item);
    queue.journal?.(); // o que o pagehide faz, de forma síncrona
    void queue.flush();
    expect(window.localStorage.getItem(WRITE_JOURNAL_KEY)).toContain('var_f5');

    // Nova página: outra fila, mesmo banco.
    const next = createWriteQueue(repo, 250, 5000, { journalStorage: window.localStorage });
    await next.recover?.();
    expect((await repo.variableExpenses.list()).map((entry) => entry.id)).toEqual(['var_f5']);
    expect(window.localStorage.getItem(WRITE_JOURNAL_KEY)).toBeNull();
  });

  it('o diário não volta uma versão mais velha por cima da gravada', async () => {
    const repo = new InMemoryFinanceRepository();
    const newer = {
      ...variable({ id: 'v', amount: 99 }),
      updatedAt: '2026-12-15T13:00:00.000Z',
      deletedAt: null,
    };
    await repo.variableExpenses.putMany([newer]);
    const older = { ...newer, amount: 1, updatedAt: '2026-12-15T12:00:00.000Z' };
    window.localStorage.setItem(
      WRITE_JOURNAL_KEY,
      JSON.stringify({ entities: [{ entity: 'variableExpenses', item: older }], settings: null })
    );
    await createWriteQueue(repo, 250, 5000, { journalStorage: window.localStorage }).recover?.();
    expect((await repo.variableExpenses.list())[0].amount).toBe(99);
  });
});

describe('TELAS-02: menu ⋮ abre dentro da tela', () => {
  it('no celular de 320 px, o menu fica entre as bordas, por cima da barra do topo', () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(320);
    render(
      createElement(OverflowMenu, {
        onExport: vi.fn(),
        onDownload: vi.fn(),
        onImportFile: vi.fn(),
        onReset: vi.fn(),
      })
    );
    const button = screen.getByRole('button', { name: 'Mais opções' });
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      left: 250,
      right: 290,
      top: 8,
      bottom: 48,
      width: 40,
      height: 40,
      x: 250,
      y: 8,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(276);
    fireEvent.click(button);
    const menu = screen.getByRole('menu');
    // Fora da barra do topo (que cria um contexto de empilhamento), direto no body.
    expect(menu.parentElement).toBe(document.body);
    const left = parseFloat(menu.style.left);
    expect(left).toBeGreaterThanOrEqual(8);
    expect(left + 276).toBeLessThanOrEqual(320 - 8);
    vi.restoreAllMocks();
  });
});

/* ---------------------------------------------------------------------------------------
 * Etapa 2 · Faturas e contas certas
 * ------------------------------------------------------------------------------------- */

const DEC_15 = () => new Date(2026, 11, 15, 12);
const JAN_1 = () => new Date(2027, 0, 1, 9);
const nubankCard = (over: Partial<Card> = {}) => card({ ...over });
const santanderCard = (over: Partial<Card> = {}) =>
  card({ id: 'card_san', name: 'Santander', closingDay: 3, dueDay: 10, ...over });
const interCard = (over: Partial<Card> = {}) =>
  card({ id: 'card_inter', name: 'Inter', closingDay: null, dueDay: null, ...over });

const billData = (over: Partial<CardBillData> = {}): CardBillData => ({
  fixedExpenses: [],
  variableExpenses: [],
  installments: [],
  monthOverrides: [],
  ...over,
});

const faceOf = (projection: CardProjection, today: string, viewMonth: string) =>
  faceModel({
    cycle: projection.cycle,
    bill: projection.bill,
    status: projection.status,
    earlier: projection.earlier,
    today,
    viewMonth,
  });

describe('DADOS-19: fatura vencida e não paga continua visível nos meses seguintes', () => {
  it('em 01/01, as faturas de dezembro não pagas aparecem como vencidas, no topo', async () => {
    const { store } = await createTestStore({
      now: JAN_1,
      data: {
        cards: [nubankCard(), santanderCard(), interCard()],
        variableExpenses: [
          variable({ id: 'v_nu', amount: 758.6, date: '2026-12-14', monthKey: '2026-12' }),
          variable({
            id: 'v_san',
            card: 'card_san',
            amount: 619.89,
            date: '2026-11-25',
            monthKey: '2026-11',
          }),
          variable({
            id: 'v_inter',
            card: 'card_inter',
            amount: 399.9,
            date: '2026-12-12',
            monthKey: '2026-12',
          }),
        ],
      },
    });
    const state = store.getState();
    expect(state.viewMonth).toBe('2027-01');
    const faces = Object.fromEntries(
      selectCardProjections(state).map((projection) => [
        projection.card.id,
        faceOf(projection, state.today, state.viewMonth),
      ])
    );
    expect([faces.card_nu.which, faces.card_nu.value, faces.card_nu.status]).toEqual([
      'earlier',
      758.6,
      'Vencida há 5 dias',
    ]);
    expect([faces.card_san.value, faces.card_san.status]).toEqual([619.89, 'Vencida há 22 dias']);
    // Sem fechamento: a fatura de dezembro (mês-calendário) também continua.
    expect([faces.card_inter.which, faces.card_inter.value]).toEqual(['earlier', 399.9]);
  });

  it('paga, sai da lista; a vencida aparece em Cartões com "Marcar fatura como paga"', async () => {
    const { store } = await renderWithStore(createElement(CardsScreen), {
      now: JAN_1,
      data: {
        cards: [santanderCard()],
        variableExpenses: [
          variable({ card: 'card_san', amount: 200, date: '2026-11-25', monthKey: '2026-11' }),
        ],
      },
    });
    const santander = screen.getByRole('article', { name: 'Santander' });
    expect(within(santander).getAllByText('Vencida há 22 dias').length).toBeGreaterThan(0);
    fireEvent.click(
      within(santander).getByRole('button', {
        name: /Marcar fatura como paga: Santander, Fatura fechada em 3 de dezembro/,
      })
    );
    const state = store.getState();
    expect(selectCardProjections(state)[0].earlier).toHaveLength(0);
  });
});

describe('DADOS-17: fatura aberta paga antes de fechar', () => {
  it('pede confirmação; compra depois do pagamento fica a pagar (não some)', async () => {
    const { store } = await renderWithStore(createElement(CardsScreen), {
      now: DEC_15,
      data: {
        cards: [nubankCard({ createdOn: '2026-12-01' })],
        variableExpenses: [variable({ amount: 758.6, date: '2026-12-10' })],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Paguei antes de fechar: Nubank' }));
    expect(store.getState().data.monthOverrides).toHaveLength(0);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/ainda está aberta/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Marcar R\$\s758,60 como pagos/ }));
    expect(store.getState().data.monthOverrides[0]).toMatchObject({
      type: 'cardBillPayment',
      paid: true,
      amount: 758.6,
    });
    expect(selectCardProjections(store.getState())[0].status.state).toBe('paid');

    store.actions.add('variableExpenses', {
      ...variable({ id: 'v_depois', amount: 500, date: '2026-12-15' }),
    });
    const [projection] = selectCardProjections(store.getState());
    expect(projection.status).toMatchObject({ state: 'open', afterPayment: 500, remaining: 500 });
    const face = faceOf(projection, '2026-12-15', '2026-12');
    expect(face.value).toBe(500);
    expect(face.note).toMatch(/R\$\s500,00 depois do pagamento/);
  });

  it('pagamento antigo (sem valor gravado) continua valendo a fatura inteira', () => {
    const cycle = selectCycleForMonth(nubankCard(), '2026-11');
    const status = billStatus(
      nubankCard(),
      cycle,
      { launched: 300, items: [], manual: null },
      [{ id: 'o', type: 'cardBillPayment', itemId: 'card_nu', monthKey: '2026-11', paid: true }],
      '2026-12-15'
    );
    expect(status.state).toBe('paid');
  });
});

describe('DADOS-30: informado menor que o lançado não esconde o lançado', () => {
  it('mostra o maior e avisa quanto o lançado passou', () => {
    const cycle = selectOpenCycle(nubankCard(), '2026-12-15');
    const bill = { launched: 758.6, items: [], manual: 500 };
    const status = billStatus(nubankCard(), cycle, bill, [], '2026-12-15');
    expect(status).toMatchObject({ total: 758.6, launchedAboveInformed: 258.6 });
    const face = faceModel({
      cycle,
      bill,
      status,
      earlier: [],
      today: '2026-12-15',
      viewMonth: '2026-12',
    });
    expect(face.value).toBe(758.6);
    expect(face.note).toMatch(/Lançado passou do informado em R\$\s258,60/);
  });
});

describe('DADOS-04 / USO-18: "paguei …" só marca o que foi nomeado e diz o que marcou', () => {
  const payContext: CaptureContext = {
    ...context,
    cards: [{ id: 'card_inter', name: 'Inter' }],
    paymentTargets: [
      {
        id: 'card_inter',
        label: 'Inter',
        type: 'cardBill',
        amount: 399.9,
        detail: 'Fatura fechada',
      },
      { id: 'fix_net', label: 'Internet', type: 'fixedExpense', amount: 119.9, done: false },
      { id: 'fix_luz', label: 'Luz', type: 'fixedExpense', amount: 180, done: false },
    ],
  };

  it('"paguei internet" marca a conta Internet, não a fatura do Inter', async () => {
    const { draft } = parseCaptureInput('paguei internet', payContext);
    expect(draft.fields).toMatchObject({
      paymentTarget: 'fix_net',
      paymentTargetType: 'fixedExpense',
    });
    expect(draft.fields.card).toBeUndefined();
    const { calls, actions } = recordingActions();
    await executeCaptureDraft(draft, payContext, actions);
    expect(calls).toEqual([['setFixedExpensePaid', 'fix_net', true]]);
    expect(savedText(draft, payContext, '')).toBe('Conta Internet, R$ 119,90, marcada como paga');
  });

  it('"paguei inter" marca a fatura e diz qual e quanto', () => {
    const { draft } = parseCaptureInput('paguei inter', payContext);
    expect(draft.fields).toMatchObject({ paymentTargetType: 'cardBill' });
    expect(savedText(draft, payContext, '')).toBe(
      'Fatura fechada do Inter, R$ 399,90, marcada como paga'
    );
  });

  it('conta e cartão com o mesmo nome vão para a conferência', () => {
    const { draft } = parseCaptureInput('paguei inter', {
      ...payContext,
      paymentTargets: [
        ...(payContext.paymentTargets ?? []),
        { id: 'fix_inter', label: 'Inter', type: 'fixedExpense', amount: 50 },
      ],
    });
    expect(draft.fields.paymentTarget).toBeUndefined();
    expect(draft.fields.card).toBeUndefined();
    expect(draft.missingFields).toContain('target');
  });
});

describe('DADOS-16: encerrar parcelamento não mexe em fatura fechada; Quitar', () => {
  const geladeira = () =>
    installment({
      id: 'inst_gel',
      name: 'Geladeira',
      card: 'card_san',
      installmentValue: 320.89,
      startMonth: '2026-06',
    });

  it('encerrar em dezembro mantém a parcela da fatura que fechou dia 3', async () => {
    const { store } = await createTestStore({
      now: DEC_15,
      data: { cards: [santanderCard()], installments: [geladeira()] },
    });
    const undo = createUndoableRemoval(store).close('installments', 'inst_gel');
    const data = store.getState().data;
    expect(data.installments[0].closedAt).toBe('2026-12');
    const closed = selectCycleForMonth(santanderCard(), '2026-12');
    expect(projectCardBill(santanderCard(), closed, data).launched).toBe(320.89);
    const next = selectCycleForMonth(santanderCard(), '2027-01');
    expect(projectCardBill(santanderCard(), next, data).launched).toBe(0);
    undo();
    expect(store.getState().data.installments[0].closedAt).toBeNull();
  });

  it('Quitar lança o restante como gasto de hoje no cartão (e tem Desfazer)', async () => {
    const { store } = await createTestStore({
      now: DEC_15,
      data: { cards: [santanderCard()], installments: [geladeira()] },
    });
    expect(planInstallmentSettle(geladeira(), santanderCard(), '2026-12-15')).toEqual({
      closedAt: '2026-12',
      count: 3,
      amount: 962.67,
    });
    const undo = createUndoableRemoval(store).settle('inst_gel', (count) => `Quitação (${count})`);
    let data = store.getState().data;
    expect(data.installments[0].closedAt).toBe('2026-12');
    expect(data.variableExpenses).toEqual([
      expect.objectContaining({
        name: 'Quitação (3)',
        amount: 962.67,
        date: '2026-12-15',
        card: 'card_san',
        paymentMethod: 'cartao',
      }),
    ]);
    undo?.();
    data = store.getState().data;
    expect(data.installments[0].closedAt).toBeNull();
    expect(data.variableExpenses).toHaveLength(0);
  });
});

describe('DADOS-25: "Fatura aberta" só quando está aberta; nada antes do cadastro', () => {
  it('mês passado: a fatura que fechou e venceu é "Fatura fechada", "Vencida há 35 dias"', () => {
    const cycle = selectCycleForMonth(santanderCard(), '2026-11');
    const bill = { launched: 419.89, items: [], manual: null };
    const status = billStatus(santanderCard(), cycle, bill, [], '2026-12-15');
    const face = faceModel({
      cycle,
      bill,
      status,
      earlier: [],
      today: '2026-12-15',
      viewMonth: '2026-11',
    });
    expect([face.label, face.status]).toEqual(['Fatura fechada', 'Vencida há 35 dias']);
    const open = selectOpenCycle(santanderCard(), '2026-12-15');
    expect(billLabel(open, billStatus(santanderCard(), open, bill, [], '2026-12-15'))).toBe(
      'Fatura aberta'
    );
  });

  it('cartão cadastrado hoje não cobra faturas que venceram antes', () => {
    const fresh = santanderCard({ createdOn: '2026-12-15' });
    const nov = selectCycleForMonth(fresh, '2026-11');
    const status = billStatus(
      fresh,
      nov,
      { launched: 100, items: [], manual: null },
      [],
      '2026-12-15'
    );
    expect(status.state).toBe('beforeCard');
    expect(
      selectEarlierBills(
        fresh,
        billData({
          variableExpenses: [
            variable({ card: 'card_san', amount: 50, date: '2026-11-20', monthKey: '2026-11' }),
          ],
        }),
        '2026-12-15'
      )
    ).toHaveLength(0);
    expect(
      createCard({ name: 'C6', dueDay: 12, closingDay: 5, initialBill: null }, '2026-12-15')
    ).toMatchObject({ createdOn: '2026-12-15' });
  });
});

describe('DADOS-31: dia 31 em fevereiro é o último dia do mês', () => {
  it('Compromissos mostra "vence dia 28" para a fixa do dia 31', async () => {
    expect(effectiveDay(31, '2027-02')).toBe(28);
    expect(effectiveDay(31, '2028-02')).toBe(29);
    await renderWithStore(createElement(FixedCommitments), {
      now: () => new Date(2027, 1, 10, 12),
      data: { fixedExpenses: [fixed({ id: 'fix_cond', name: 'Condomínio', dueDay: 31 })] },
    });
    expect(screen.getByText(/vence dia 28/)).toBeInTheDocument();
    expect(screen.queryByText(/vence dia 31/)).not.toBeInTheDocument();
  });
});

describe('DADOS-32: receita não vira "recebida" sozinha', () => {
  it('depois do dia fica a confirmar; a sobra não muda', async () => {
    const { buildMonthView } = await import('../shared/selectors/buildMonth');
    const { selectMonthMargin } = await import('../shared/selectors/monthMargin');
    const { parseMonthKey } = await import('../shared/lib/dates');
    const freela = revenue({
      id: 'rev_freela',
      name: 'Freela',
      baseAmount: 1200,
      paymentDay: 20,
      recurring: false,
      startMonth: '2026-12',
    });
    const state = {
      fixedExpenses: [],
      installments: [],
      monthOverrides: [],
      revenues: [freela],
      today: '2026-12-21',
    };
    const view = buildMonthView(state, parseMonthKey('2026-12'));
    expect(view.revenues[0]).toMatchObject({ received: false, toConfirm: true });
    const confirmed = buildMonthView(
      {
        ...state,
        monthOverrides: [
          {
            id: 'o',
            type: 'revenuePayment',
            itemId: 'rev_freela',
            monthKey: '2026-12',
            paid: true,
          },
        ],
      },
      parseMonthKey('2026-12')
    );
    const margin = (v: typeof view) =>
      selectMonthMargin({ monthView: v, monthKey: '2026-12', today: '2026-12-21' });
    expect(margin(view).S).toBe(margin(confirmed).S);
    expect(margin(view).toReceive).toBe(1200);
  });
});

describe('Receita: editar o valor pergunta "só este mês / daqui em diante"', () => {
  const fields = {
    name: 'Salário',
    amount: 8000,
    startMonth: '2026-01',
    paymentDay: 5,
    recurring: true,
  };

  it('daqui em diante encerra a receita antiga; só este mês vira valor do mês', () => {
    const plan = planRevenueEdit(revenue(), fields, '2026-12', 'forward', 'rev_new');
    expect(plan).toMatchObject({
      kind: 'split',
      closeOld: { endMonth: '2026-11' },
      next: { id: 'rev_new', baseAmount: 8000, startMonth: '2026-12' },
    });
    expect(planRevenueEdit(revenue(), fields, '2026-12', 'month', 'x')).toEqual({
      kind: 'monthOnly',
      patch: { name: 'Salário' },
      amount: 8000,
    });
    // Mudar o dia não deixa escolher "só este mês".
    expect(
      planRevenueEdit(revenue(), { ...fields, paymentDay: 10 }, '2026-12', 'month', 'y').kind
    ).toBe('split');
    // Receita que começa no mês visto: grava no próprio registro.
    expect(
      planRevenueEdit(
        revenue({ startMonth: '2026-12' }),
        { ...fields, startMonth: '2026-12' },
        '2026-12',
        'forward',
        'z'
      ).kind
    ).toBe('inPlace');
  });

  it('o recebimento de dezembro passa para a receita nova', () => {
    const { move } = revenueOverridesToMove(
      [
        { id: 'a', type: 'revenuePayment', itemId: 'rev_salario', monthKey: '2026-12', paid: true },
        { id: 'b', type: 'revenuePayment', itemId: 'rev_salario', monthKey: '2026-11', paid: true },
      ],
      'rev_salario',
      '2026-12'
    );
    expect(move.map((item) => item.id)).toEqual(['a']);
  });
});

describe('TELAS-01 / DADOS-26: Próximos vencimentos', () => {
  it('atrasadas primeiro, faturas junto, sem fixa paga no cartão', () => {
    const projections: CardProjection[] = [santanderCard()].map((item) => {
      const data = billData({
        variableExpenses: [
          variable({ card: 'card_san', amount: 200, date: '2026-11-25', monthKey: '2026-11' }),
        ],
      });
      const cycle = selectOpenCycle(item, '2026-12-15');
      const bill = projectCardBill(item, cycle, data);
      return {
        card: item,
        cycle,
        bill,
        status: billStatus(item, cycle, bill, [], '2026-12-15'),
        earlier: selectEarlierBills(item, data, '2026-12-15'),
      };
    });
    const fixedItems = [
      { ...fixed(), paid: false },
      { ...fixed({ id: 'fix_luz', name: 'Luz', dueDay: 18 }), paid: false },
      {
        ...fixed({
          id: 'fix_acad',
          name: 'Academia',
          dueDay: 28,
          paymentMethod: 'cartao',
          card: 'card_san',
        }),
        paid: false,
      },
    ];
    const items = selectUpcoming(fixedItems, projections, '2026-12', '2026-12-15');
    expect(items.map((item) => [item.name, item.late])).toEqual([
      ['Aluguel', true],
      ['Santander', true],
      ['Luz', false],
    ]);
  });

  it('cada linha abre o item', async () => {
    const onOpenCommitments = vi.fn();
    const onOpenCards = vi.fn();
    await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards,
        onOpenCommitments,
      }),
      {
        now: DEC_15,
        data: {
          revenues: [revenue()],
          fixedExpenses: [fixed()],
          cards: [santanderCard()],
          variableExpenses: [
            variable({ card: 'card_san', amount: 200, date: '2026-11-25', monthKey: '2026-11' }),
          ],
        },
      }
    );
    const list = screen.getByRole('region', { name: 'Próximos vencimentos' });
    expect(within(list).getByText('Atrasada há 10 dias')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: /Aluguel/ }));
    expect(onOpenCommitments).toHaveBeenCalledWith('fix_aluguel');
    fireEvent.click(within(list).getByRole('button', { name: /Fatura Santander/ }));
    expect(onOpenCards).toHaveBeenCalledWith('card_san');
  });
});

describe('TELAS-12 / DADOS-42: Hoje → Cartões abre a fatura clicada; nenhum cartão some', () => {
  it('a face abre a fatura daquele cartão; o terceiro aparece como "+1 cartão"', async () => {
    const onOpenCards = vi.fn();
    await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards,
        onOpenCommitments: vi.fn(),
      }),
      {
        now: DEC_15,
        data: { cards: [nubankCard(), santanderCard(), interCard()] },
      }
    );
    const bills = screen.getByRole('region', { name: 'Faturas' });
    expect(within(bills).getByText('2 de 3 cartões · ver todos')).toBeInTheDocument();
    // O que não cabe aparece com o nome (aqui o Santander, que só vence em janeiro).
    expect(
      within(bills).getByRole('button', { name: /\+1 cartão · Santander/ })
    ).toBeInTheDocument();
    fireEvent.click(within(bills).getByRole('button', { name: /^Nubank/ }));
    expect(onOpenCards).toHaveBeenCalledWith('card_nu');
  });

  it('Cartões abre já com a fatura pedida', async () => {
    await renderWithStore(createElement(CardsScreen, { focusCardId: 'card_san' }), {
      now: DEC_15,
      data: { cards: [nubankCard(), santanderCard()] },
    });
    const open = screen
      .getAllByRole('article')
      .filter((article) => article.querySelector('details')?.open)
      .map((article) => article.getAttribute('aria-labelledby'));
    expect(open).toEqual(['card-card_san']);
  });
});
