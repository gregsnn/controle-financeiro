import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement, Fragment, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverflowMenu } from '../app/components/OverflowMenu';
import { SideNav } from '../app/components/SideNav';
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
import {
  buildParsedRows,
  recentExpenses,
  toExistingDraft,
} from '../features/capture/components/captureView';
import { CaptureReviewModal } from '../features/capture/components/CaptureReviewModal';
import { CaptureSheet } from '../features/capture/components/CaptureSheet';
import { parseReceiptCaptureSource } from '../features/capture/engine/ocr/receiptParser';
import { getExpenseCard } from '../shared/selectors/expenseCard';
import { isAnyModalOpen, ModalShell } from '../shared/ui/modals';
import App from '../app/App';
import { ToastHost } from '../shared/ui/Toast';
import { importErrorText } from '../app/lib/backupSummary';
import { CaptureImpact } from '../features/capture/components/CaptureImpact';
import { CaptureLive, liveImpact } from '../features/capture/components/CaptureLive';
import type { CaptureDraft } from '../features/capture/engine/types';
import { EntriesScreen, ExpenseCreateModal } from '../features/expenses';
import { suggestExpenseCategory } from '../features/capture';
import { buildVariableExpensePayload } from '../features/expenses/components/variable/variableExpenseForm';
import {
  createInstallmentEmptyForm,
  installmentValueOf,
} from '../features/installments/components/installmentFormHelpers';
import { MonthMap } from '../features/today/components/MonthMap';
import { PaceHero } from '../features/today/components/PaceHero';
import { projectLeftover } from '../features/today/components/projection';
import type { FinanceData } from '../shared/domain/types';
import {
  dayLevel,
  selectMonthMargin,
  shownStatus,
  simulateSpend,
  todayOver,
} from '../shared/selectors/monthMargin';
import { selectFirstUse, selectMonthView, selectViewMonthMargin } from '../shared/state/selectors';
import { ALLOWED_PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from '../shared/domain/constants';
import { validateBackup, NOT_A_BACKUP } from '../shared/persistence/backup/backupValidation';
import {
  buildExportData,
  buildFinanceDataFromBackup,
} from '../shared/persistence/backup/exportData';
import { backupStatus } from '../app/lib/backupReminder';
import { emptyFinanceData } from '../shared/persistence/schema';
import { CATEGORIES, VARIABLE_CATEGORIES } from '../shared/ui/constants';
import { card, fixed, installment, revenue, TODAY, variable } from './fixtures';
import { renderWithStore } from './renderWithStore';
import { lastAnnouncement } from '../shared/ui/announce';
import { ScopeField, type EditScope } from '../shared/ui/crud/ScopeField';
import type { Card } from '../shared/domain/types';
import { CardsScreen } from '../features/cards';
import { createCard } from '../features/cards/components/cardForm';
import { FixedCommitments } from '../features/expenses';
import { TodayScreen } from '../features/today';
import { selectAttention } from '../features/today/components/attention';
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

  it('paga, sai da lista; a vencida aparece em Cartões com "Paguei a fatura de …"', async () => {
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
    fireEvent.click(within(santander).getByRole('button', { name: 'Ver a fatura do Santander' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Fatura do Santander' })).getByRole('button', {
        name: /Paguei a fatura de dezembro: Santander, Fatura fechada em 3 de dezembro/,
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
    fireEvent.click(screen.getByRole('button', { name: 'Ver a fatura do Nubank' }));
    fireEvent.click(screen.getByRole('button', { name: 'Paguei antes de fechar: Nubank' }));
    expect(store.getState().data.monthOverrides).toHaveLength(0);
    const dialog = screen.getByRole('dialog', { name: 'A fatura do Nubank ainda está aberta' });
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

describe('TELAS-01 / DADOS-26: Próximos vencimentos (agora em "Precisa de atenção")', () => {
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
    const items = selectAttention(fixedItems, [], projections, '2026-12', '2026-12-15');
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
    const list = screen.getByRole('region', { name: 'Precisa de atenção' });
    expect(within(list).getByText('Atrasada há 10 dias')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: /^Aluguel/ }));
    expect(onOpenCommitments).toHaveBeenCalledWith('fix_aluguel');
    fireEvent.click(within(list).getByRole('button', { name: /^Fatura Santander/ }));
    expect(onOpenCards).toHaveBeenCalledWith('card_san');
  });
});

describe('TELAS-12 / DADOS-42: Hoje → Cartões abre a fatura clicada; nenhum cartão some', () => {
  it('a fatura em Hoje abre aquele cartão; a conta do mês leva às faturas dos 3 cartões', async () => {
    const onOpenCards = vi.fn();
    await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards,
        onOpenCommitments: vi.fn(),
      }),
      {
        now: DEC_15,
        data: {
          revenues: [revenue()],
          cards: [nubankCard(), santanderCard(), interCard()],
          variableExpenses: [variable({ amount: 80, date: '2026-12-14' })],
        },
      }
    );
    const attention = screen.getByRole('region', { name: 'Precisa de atenção' });
    // Nubank fecha dia 20 (em 5 dias); o Inter, sem fechamento, pede o dia.
    fireEvent.click(within(attention).getByRole('button', { name: /^Fatura Nubank/ }));
    expect(onOpenCards).toHaveBeenCalledWith('card_nu');
    expect(within(attention).getByText('Inter: informe o fechamento')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /3 cartões · ver faturas/ }));
    expect(onOpenCards).toHaveBeenLastCalledWith();
  });

  it('Cartões abre já com a fatura pedida', async () => {
    await renderWithStore(createElement(CardsScreen, { focusCardId: 'card_san' }), {
      now: DEC_15,
      data: { cards: [nubankCard(), santanderCard()] },
    });
    // No celular, a fatura pedida já chega aberta na folha de baixo.
    expect(screen.getByRole('dialog', { name: 'Fatura do Santander' })).toBeInTheDocument();
  });
});

/* ───────────── Etapa 3 · Anotar gasto à prova de frases comuns ───────────── */

const sampleCards: Card[] = [
  card(),
  card({ id: 'card_san', name: 'Santander', closingDay: 3, dueDay: 10 }),
  card({ id: 'card_inter', name: 'Inter', closingDay: null, dueDay: null }),
];
/** Como no app: hoje = terça 15/12/2026, cartões do exemplo (ids "card_…"). */
const sampleContext: CaptureContext = {
  ...context,
  categories: { ...CATEGORIES, ...VARIABLE_CATEGORIES },
  cards: sampleCards,
  paymentTargets: [],
};
const sheetDraft = (text: string, ctx: CaptureContext = sampleContext) => {
  const draft = deriveDraft(text, ctx);
  if (!draft) throw new Error(`sem rascunho: ${text}`);
  return draft;
};

describe('DADOS-05 / USO-06: o valor não some com palavras comuns', () => {
  it('crédito, amanhã, dias da semana, apelidos e espécie depois do valor', () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ['uber 15 crédito', { amount: 15, description: 'uber', paymentMethod: 'cartao' }],
      ['mercado 54 amanhã', { amount: 54, description: 'mercado', date: '2026-12-16' }],
      ['padaria 12 sexta', { amount: 12, description: 'padaria', date: '2026-12-11' }],
      ['café 5 sábado', { amount: 5, description: 'café', date: '2026-12-12' }],
      ['uber 15 san', { amount: 15, description: 'uber', card: 'card_san' }],
      ['mercado 100 espécie', { amount: 100, description: 'mercado', paymentMethod: 'dinheiro' }],
      ['sexta uber 20', { amount: 20, description: 'uber', date: '2026-12-11' }],
      ['amanhã mercado 54', { amount: 54, description: 'mercado', date: '2026-12-16' }],
      ['uber 15 nu', { amount: 15, description: 'uber', card: 'card_nu' }],
    ];
    for (const [text, expected] of cases) {
      expect(sheetDraft(text).fields, text).toMatchObject(expected);
    }
  });

  it('a terça de hoje é hoje; "uber 15 crédito" com vários cartões pede o cartão', () => {
    expect(sheetDraft('ônibus 5 terça').fields.date).toBe('2026-12-15');
    const credit = sheetDraft('uber 15 crédito');
    expect(credit.missingFields).toContain('card');
    const single = sheetDraft('uber 15 crédito', { ...sampleContext, cards: [card()] });
    expect(single.fields).toMatchObject({ card: 'card_nu', paymentMethod: 'cartao' });
    expect(single.missingFields).toEqual([]);
  });

  it('número entre palavras desconhecidas fica como valor, mas pede conferência', () => {
    const draft = sheetDraft('uber 15 xyz');
    expect(draft.fields.amount).toBe(15);
    expect(draft.warnings.length).toBeGreaterThan(0);
  });
});

describe('DADOS-06: data com ano sai da descrição', () => {
  it('"5/12/2026" e "05/12/26" gravam "Mercado" no dia 5', async () => {
    for (const text of ['mercado 41 5/12/2026', 'mercado 40 05/12/26']) {
      const { calls, actions } = recordingActions();
      await executeCaptureDraft(
        sheetDraft(text),
        { currentMonthKey: '2026-12', cards: sampleCards },
        actions
      );
      expect(calls[0][1]).toMatchObject({ name: 'Mercado', date: '2026-12-05' });
    }
  });
});

describe('DADOS-07: cupom pago no crédito vem como cartão', () => {
  const receipt = (text: string, ctx: CaptureContext = sampleContext) =>
    parseReceiptCaptureSource(
      text.startsWith('<')
        ? { text, fileName: 'nota.xml', mimeType: 'application/xml', confidence: null }
        : { text, fileName: 'cupom.txt', mimeType: 'text/plain', confidence: null },
      ctx
    ).drafts[0];
  const cupom = [
    'PADARIA PAO QUENTE LTDA',
    'CNPJ 00.000.000/0001-00',
    '12/12/2026 08:31',
    'PAO FRANCES 1KG 18,90',
    'CAFE 500G 27,50',
    'TOTAL R$ 46,40',
    'FORMA PAGAMENTO: CARTAO DE CREDITO',
  ].join('\n');

  it('com vários cartões, é cartão e pede para escolher', () => {
    const draft = receipt(cupom);
    expect(draft.fields).toMatchObject({ amount: 46.4, paymentMethod: 'cartao' });
    expect(draft.fields.card).toBeUndefined();
    expect(draft.missingFields).toContain('card');
  });

  it('com um cartão só, usa ele', () => {
    const draft = receipt(cupom, { ...sampleContext, cards: [card()] });
    expect(draft.fields).toMatchObject({ paymentMethod: 'cartao', card: 'card_nu' });
    expect(draft.missingFields).not.toContain('card');
  });

  it('XML com tPag 03 é cartão; sem forma reconhecida não presume Pix', () => {
    const xml = receipt(
      '<nfeProc><NFe><infNFe><emit><xNome>MERCADO BOM</xNome></emit><ide><dhEmi>2026-12-12T10:00:00-03:00</dhEmi></ide><det nItem="1"><prod><xProd>ARROZ</xProd></prod></det><total><ICMSTot><vNF>46.40</vNF></ICMSTot></total><pag><detPag><tPag>03</tPag><vPag>46.40</vPag></detPag></pag></infNFe></NFe></nfeProc>'
    );
    expect(xml.fields.paymentMethod).toBe('cartao');
    const none = receipt(['PADARIA', 'TOTAL R$ 12,00'].join('\n'));
    expect(none.fields.paymentMethod).toBeUndefined();
    expect(none.missingFields).toContain('paymentMethod');
  });
});

describe('DADOS-08: com outro mês aberto, o Anotar usa hoje e mostra a data', () => {
  it('novembro aberto: "uber 10 pix" vai para hoje, com o chip do dia avisando', () => {
    const november = { ...sampleContext, currentMonthKey: '2026-11' };
    const draft = sheetDraft('uber 10 pix', november);
    expect(draft.fields.date).toBe('2026-12-15');
    const day = buildParsedRows(draft, november).find((row) => row.key === 'day');
    expect(day?.value).toMatch(/^Hoje/);
    expect(day?.reason).toMatch(/fora de novembro/);
    // Data escrita continua mandando ("dia 10" é do mês visto).
    expect(sheetDraft('uber 10 pix dia 10', november).fields.date).toBe('2026-11-10');
  });
});

describe('DADOS-09 / USO-17: repetir mostra o nome do cartão e os gastos recentes', () => {
  it('rótulo com o cartão pelo nome e até 3 gastos diferentes, do mais recente', () => {
    const items = [
      variable({ id: 'a', name: 'Pizza', amount: 30, updatedAt: '2026-12-15T10:00:00Z' }),
      variable({
        id: 'b',
        name: 'Uber',
        amount: 23,
        paymentMethod: 'pix',
        card: null,
        updatedAt: '2026-12-15T09:00:00Z',
      }),
      variable({ id: 'c', name: 'Pizza', amount: 30, updatedAt: '2026-12-14T09:00:00Z' }),
      variable({ id: 'd', name: 'Café', amount: 8.5, paymentMethod: 'dinheiro', card: null }),
    ];
    const recent = recentExpenses(items, sampleCards);
    expect(recent.map((item) => item.label.replace(/\s/g, ' '))).toEqual([
      'Pizza · R$ 30,00 · Nubank',
      'Uber · R$ 23,00 · Pix',
      'Café · R$ 8,50 · Dinheiro',
    ]);
    expect(recent.map((item) => item.label).join(' ')).not.toMatch(/card_/);
    // A frase volta para o mesmo cartão.
    expect(sheetDraft(recent[0].text).fields).toMatchObject({ card: 'card_nu', amount: 30 });
  });
});

describe('DADOS-10: dinheiro, vale e cartão não cadastrado', () => {
  it('"dinheiro" e "vr" viram formas de pagamento, não Pix nem nome', async () => {
    for (const [text, method, name] of [
      ['mercado 100 dinheiro', 'dinheiro', 'Mercado'],
      ['almoço 32 vr', 'vale', 'Almoço'],
    ]) {
      const { calls, actions } = recordingActions();
      await executeCaptureDraft(
        sheetDraft(text),
        { currentMonthKey: '2026-12', cards: sampleCards },
        actions
      );
      expect(calls[0][1]).toMatchObject({ name, paymentMethod: method, card: null, paid: true });
    }
    expect(PAYMENT_METHOD_LABELS.dinheiro).toBe('Dinheiro');
  });

  it('sem o Nubank cadastrado, "mercado 230 nubank" avisa e não salva no Pix', () => {
    const empty = { ...sampleContext, cards: [] };
    const draft = sheetDraft('mercado 230 nubank', empty);
    expect(draft.fields).toMatchObject({ description: 'mercado', unknownCard: 'Nubank' });
    expect(draft.missingFields).toContain('card');
    const payment = buildParsedRows(draft, empty).find((row) => row.key === 'payment');
    expect(payment?.value).toBe('Nubank? (não cadastrado)');
  });

  it('backup antigo continua igual; gasto em dinheiro não entra em fatura', () => {
    const old = variable({ paymentMethod: 'pix', card: null });
    expect(getExpenseCard(old)).toBeNull();
    expect(getExpenseCard(variable({ paymentMethod: 'dinheiro', card: null }))).toBeNull();
    expect(getExpenseCard(variable({ paymentMethod: 'vale', card: null }))).toBeNull();
    // Backup com a forma nova volta igual.
    const data = {
      ...emptyFinanceData(),
      variableExpenses: [variable({ id: 'v_cash', paymentMethod: 'dinheiro', card: null })],
    };
    const result = validateBackup(buildExportData(data));
    expect(result.ok && result.data.variableExpenses[0]).toMatchObject({
      paymentMethod: 'dinheiro',
      card: null,
    });
  });
});

describe('DADOS-11 / USO-27: "gastei 50 no ifood" vira "iFood"; fixa com o mesmo nome avisa', () => {
  it('sem verbo nem preposição, com a grafia da marca', async () => {
    const { calls, actions } = recordingActions();
    await executeCaptureDraft(
      sheetDraft('gastei 50 no ifood'),
      { currentMonthKey: '2026-12', cards: sampleCards },
      actions
    );
    expect(calls[0][1]).toMatchObject({ name: 'iFood', amount: 50 });
  });

  it('"netflix 39,90" com a fixa Netflix: marca a fixa em vez de duplicar', () => {
    const ctx = {
      ...sampleContext,
      paymentTargets: [
        {
          id: 'fix_netflix',
          label: 'Netflix',
          type: 'fixedExpense' as const,
          amount: 39.9,
          cardName: 'Nubank',
        },
      ],
    };
    const draft = sheetDraft('netflix 39,90', ctx);
    expect(draft.intent).toBe('variableExpense');
    const existing = findExistingCommitment(draft, ctx);
    expect(existing?.id).toBe('fix_netflix');
    expect(toExistingDraft(draft, existing!, 'mark').fields.paymentTarget).toBe('fix_netflix');
    // "mercado 50" não casa com uma fixa "Mercado mensal".
    const other = {
      ...ctx,
      paymentTargets: [{ id: 'f2', label: 'Mercado mensal', type: 'fixedExpense' as const }],
    };
    expect(findExistingCommitment(sheetDraft('mercado 50', other), other)).toBeNull();
  });
});

describe('USO-05: sem valor, o aviso diz "Falta o valor" e o chip diz qual campo falta', () => {
  it('"mercado" é gasto sem valor; "mercado 0" explica o zero', () => {
    const draft = sheetDraft('mercado');
    const rows = buildParsedRows(draft, sampleContext);
    expect(rows.find((row) => row.key === 'intent')).toBeUndefined();
    const amount = rows.find((row) => row.key === 'amount');
    expect(amount?.value).toBe('Falta o valor');
    expect(rows.map((row) => row.value)).not.toContain('Falta preencher');
    const zero = buildParsedRows(sheetDraft('mercado 0'), sampleContext).find(
      (row) => row.key === 'amount'
    );
    expect(zero?.reason).toBe('O valor precisa ser maior que zero.');
  });

  it('Enter sem valor mostra "Falta o valor"', async () => {
    await renderWithStore(createElement(CaptureSheet, { open: true, onClose: () => {} }), {
      now: TODAY,
      data: { cards: [card()] },
    });
    fireEvent.change(screen.getByLabelText('O que você gastou'), {
      target: { value: 'mercado 0' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('O valor precisa ser maior que zero.');
  });
});

describe('USO-14: Conferir lançamento mostra só os campos do tipo', () => {
  const open = (text: string) =>
    render(
      createElement(CaptureReviewModal, {
        draft: sheetDraft(text),
        captureContext: sampleContext,
        executorActions: recordingActions().actions,
        onClose: () => {},
        onSaved: () => {},
        onSavedAndAddAnother: () => {},
      })
    );

  it('gasto no Pix: cabeçalho "Gasto", sem parcelas, cartão nem "o que foi pago"', () => {
    open('uber 30 pix');
    expect(screen.getByText(/^Gasto · Uber · R\$\s30,00$/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Parcelas/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Cartão/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^O que foi pago/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Repete todo mês')).not.toBeInTheDocument();
    const categories = within(screen.getByLabelText('Categoria')).getAllByRole('option');
    expect(categories[0]).toHaveTextContent('Mercado');
  });

  it('data inválida: explica que 31/02 não existe', () => {
    open('uber 30 dia 31/02');
    expect(screen.getByText('31/02 não existe. Escolha outro dia.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('31/02 não existe. Escolha outro dia.');
  });
});

describe('TELAS-18: Ctrl+K não abre por cima de outro diálogo; Esc fecha só o de cima', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('Esc fecha só o diálogo de cima', () => {
    const below = vi.fn();
    const above = vi.fn();
    render(
      createElement(
        'div',
        null,
        createElement(ModalShell, { open: true, title: 'Embaixo', onClose: below, children: 'a' }),
        createElement(ModalShell, { open: true, title: 'Em cima', onClose: above, children: 'b' })
      )
    );
    expect(isAnyModalOpen()).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(above).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
  });

  it('com "Adicionar conta fixa" aberto, Ctrl+K não abre o Anotar e o que foi digitado fica', async () => {
    window.history.replaceState(null, '', '/#/compromissos');
    await renderWithStore(createElement(App), { now: TODAY, data: { cards: [card()] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Nova conta' }));
    fireEvent.click(screen.getByRole('button', { name: /^Conta fixa/ }));
    const form = screen.getByRole('dialog');
    const name = within(form).getAllByRole('textbox')[0];
    fireEvent.change(name, { target: { value: 'Plano de saude' } });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog', { name: 'Anotar gasto' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(name).toHaveValue('Plano de saude');
  });
});

// ---------------------------------------------------------------------------------------
// Etapa 4 · Um vocabulário e números que concordam
// ---------------------------------------------------------------------------------------

/** 15/12: Salário 7.500, Aluguel 1.650 (livre 5.850, plano do dia R$ 188,71). */
const etapa4Data = (extra: Partial<FinanceData> = {}): Partial<FinanceData> => ({
  revenues: [revenue()],
  fixedExpenses: [fixed()],
  variableExpenses: [
    variable({ id: 'v1', name: 'Mercado', amount: 150, date: '2026-12-02' }),
    variable({ id: 'v2', name: 'Jantar', amount: 300, date: '2026-12-05' }),
  ],
  ...extra,
  // Já usa o app desde novembro (o primeiro mês de uso é outro caso, DADOS-33).
  ...(extra.variableExpenses?.length === 0
    ? {}
    : {
        variableExpenses: [
          variable({
            id: 'v0',
            name: 'Feira',
            amount: 80,
            date: '2026-11-20',
            monthKey: '2026-11',
          }),
          ...(extra.variableExpenses ?? [
            variable({ id: 'v1', name: 'Mercado', amount: 150, date: '2026-12-02' }),
            variable({ id: 'v2', name: 'Jantar', amount: 300, date: '2026-12-05' }),
          ]),
        ],
      }),
});

/** Margem de dezembro com uma fatura informada acima do lançado de `gap` reais. */
async function marginWithGap(gap: number) {
  const { store } = await createTestStore({ now: DEC_15, data: etapa4Data() });
  const state = store.getState();
  return selectMonthMargin({
    monthView: selectMonthView(state),
    monthKey: state.viewMonth,
    today: state.today,
    billGap: gap,
    firstUse: selectFirstUse(state),
  });
}

const draftOf = (amount: number) =>
  ({
    id: 'd',
    rawText: '',
    intent: 'variableExpense',
    confidence: 'high',
    warnings: [],
    fields: { amount },
    missingFields: [],
    alternatives: [],
  }) as unknown as CaptureDraft;

describe('DADOS-20: o mesmo "por dia" na prévia, na confirmação e no Hoje', () => {
  it('Q = sobra ÷ dias depois de hoje, igual na prévia e na confirmação', async () => {
    const { store } = await createTestStore({ now: DEC_15, data: etapa4Data() });
    const margin = selectViewMonthMargin(store.getState());
    // Sobra 5.850 − 450 = 5.400; depois de hoje faltam 16 dias: 337,50 por dia.
    expect(margin.S).toBe(5400);
    expect(margin.Q).toBe(337.5);
    const live = liveImpact(draftOf(200), margin, '2026-12-15')!;
    const after = simulateSpend(margin, 200);
    expect(live.after.Q).toBe(after.Q);
    expect(after.Q).toBe(325);

    const { unmount } = render(createElement(CaptureLive, live));
    expect(
      screen.getByText('Pode gastar por dia (a partir de amanhã)').nextSibling
    ).toHaveTextContent(/R\$\s337,50\s*R\$\s325,00/);
    unmount();
    render(
      createElement(CaptureImpact, {
        before: margin,
        after,
        monthKey: '2026-12',
        saved: 'Mercado, R$ 200,00',
        canUndo: true,
        onUndo: () => {},
        onAnother: () => {},
      })
    );
    expect(screen.getByText(/por dia, a partir de amanhã: R\$\s325,00/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s337,50 por dia a partir de amanhã/)).toBeInTheDocument();
  });

  it('o Hoje diz o mesmo número', async () => {
    const { container } = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: DEC_15, data: etapa4Data() }
    );
    expect(container.querySelector('.hero-foot')).toHaveTextContent(/R\$\s337,50 por dia/);
  });
});

describe('DADOS-21 / USO-20: uma régua só para o dia no Mapa do mês e em Lançamentos', () => {
  // Hoje 250: acima do plano do dia (188,71), dentro do que podia hoje (≈ 333).
  const data = () =>
    etapa4Data({
      variableExpenses: [
        variable({ id: 'v1', name: 'Mercado', amount: 150, date: '2026-12-02' }),
        variable({ id: 'v2', name: 'Jantar', amount: 300, date: '2026-12-05' }),
        variable({ id: 'v3', name: 'Loja', amount: 250, date: '2026-12-15' }),
      ],
    });

  it('hoje fica "dentro" nas duas telas; o dia passado acima do plano diz "+ R$ X"', async () => {
    const today = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: DEC_15, data: data() }
    );
    expect(today.container.querySelector('.map-bar.today')).toHaveClass('ok');
    today.unmount();

    await renderWithStore(createElement(EntriesScreen), { now: DEC_15, data: data() });
    const todayGroup = screen.getByRole('region', { name: /^Hoje/ });
    expect(within(todayGroup).getByText('Dentro do que podia hoje')).toBeInTheDocument();
    expect(within(todayGroup).getByText(/que podia gastar hoje/)).toBeInTheDocument();
    const dinner = screen.getByRole('region', { name: /sábado, 5/i });
    expect(within(dinner).getByText(/do plano do dia/)).toBeInTheDocument();
    expect(within(dinner).getByText(/^Acima do plano: \+ R\$\s111,29$/)).toBeInTheDocument();
    expect(screen.queryByText(/Perto do plano/)).toBeNull();
  });

  it('"quase no limite" só para quem não passou; passou é sempre "acima"', () => {
    expect(dayLevel(160, 188.71)).toBe('near');
    expect(dayLevel(188.71, 188.71)).toBe('near');
    expect(dayLevel(188.72, 188.71)).toBe('over');
    expect(dayLevel(100, 188.71)).toBe('ok');
  });
});

describe('DADOS-22: "a mais/a menos que o previsto" conta a fatura informada acima do lançado', () => {
  it('o selo soma o gasto e a fatura além do lançado', async () => {
    // Previsto até hoje: 5.850 × 15 ÷ 31 = 2.830,65; gasto 450 → 2.380,65 a menos.
    expect((await marginWithGap(0)).diff).toBeCloseTo(450 - 2830.65, 2);
    // Com R$ 548,10 de fatura além do lançado: 1.832,55 a menos.
    const margin = await marginWithGap(548.1);
    expect(margin.diff).toBeCloseTo(450 + 548.1 - 2830.65, 2);
    render(
      createElement(PaceHero, {
        margin,
        monthKey: '2026-12',
        onAddRevenue: vi.fn(),
        onOpenCommitments: vi.fn(),
      })
    );
    expect(
      screen.getByText(/^R\$\s1\.832,55 a menos que o previsto até hoje$/)
    ).toBeInTheDocument();
  });
});

describe('DADOS-23: "Estourou" só quando o mês passou do livre', () => {
  it('ritmo alto com sobra é "Apertando"', async () => {
    const margin = await marginWithGap(3000);
    expect(margin.S).toBeGreaterThan(0);
    expect(margin.r).toBeGreaterThan(1.2);
    expect(margin.status).toBe('warn');
    expect((await marginWithGap(6000)).status).toBe('over');
  });
});

describe('DADOS-24: falta no mês sem "corte por dia"; previsão sem repetir gasto pontual', () => {
  it('o herói diz quanto falta, e a previsão não multiplica a viagem', async () => {
    const data = etapa4Data({
      variableExpenses: [
        variable({ id: 'v1', name: 'Mercado', amount: 150, date: '2026-12-02' }),
        variable({ id: 'v2', name: 'Viagem', amount: 6000, date: '2026-12-15' }),
      ],
    });
    const { container } = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: DEC_15, data }
    );
    // Sobra 5.850 − 6.150 = −300.
    expect(container.querySelector('.hero-foot')).toHaveTextContent(
      /Faltam R\$\s300,00 para fechar o mês no zero/
    );
    expect(container.querySelector('.hero-foot')).not.toHaveTextContent(/corte/i);
    // Ritmo sem a viagem: 150 em 15 dias = 10 por dia; 16 dias depois de hoje = 160.
    expect(
      screen.getByText(/^Se continuar assim, faltam R\$\s460,00 no fim do mês$/)
    ).toBeInTheDocument();
  });

  it('projectLeftover deixa de fora o dia com gasto pontual grande', async () => {
    const { store } = await createTestStore({ now: DEC_15, data: etapa4Data() });
    const margin = selectViewMonthMargin(store.getState());
    const daily = new Array(31).fill(0);
    daily[1] = 150;
    daily[4] = 300;
    expect(projectLeftover(margin, daily)).toEqual({
      amount: 5400 - (450 / 15) * 16,
      oneOff: false,
    });
    daily[9] = 5000;
    expect(projectLeftover({ ...margin, S: 400 }, daily)?.oneOff).toBe(true);
  });
});

describe('DADOS-27: dias acima no mapa não contam os "quase no limite"', () => {
  it('um dia quase no limite e um acima: "1 dia acima do plano"', () => {
    const daily = [150, 280].concat(new Array(28).fill(0));
    render(createElement(MonthMap, { daily, plan: 158.01, day: 30 }));
    expect(screen.getByText('1 dia acima do plano')).toBeInTheDocument();
    expect(
      screen.getByRole('slider', {
        name: 'Mapa do mês',
        description: /1 quase no limite e 1 acima do plano do dia/,
      })
    ).toBeInTheDocument();
  });
});

describe('DADOS-28: herói muda cor, selo e sinal quando hoje passou do que podia', () => {
  it('mostra o valor negativo, troca o selo e não diz "você gastou menos"', async () => {
    const data = etapa4Data({
      variableExpenses: [
        variable({ id: 'v1', name: 'Mercado', amount: 150, date: '2026-12-02' }),
        variable({ id: 'v2', name: 'Loja', amount: 400, date: '2026-12-15' }),
      ],
    });
    const { container } = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: DEC_15, data }
    );
    expect(screen.getByText('Hoje você passou do que podia gastar')).toBeInTheDocument();
    expect(screen.getByText('Passou hoje')).toBeInTheDocument();
    expect(screen.queryByText('No ritmo')).toBeNull();
    expect(container.querySelector('.hero.cota.ok')).toBeNull();
    expect(container.querySelector('.amount.over')).toHaveTextContent(/64,71/);
    expect(container.querySelector('.amount.over small')).toHaveTextContent('−');
    expect(container.querySelector('.hero-foot')).not.toHaveTextContent('gastou menos');
  });

  it('o menu lateral usa o mesmo selo (shownStatus) e o último dia não conta', async () => {
    const data = etapa4Data({
      variableExpenses: [variable({ id: 'v2', name: 'Loja', amount: 400, date: '2026-12-15' })],
    });
    const { store } = await createTestStore({ now: DEC_15, data });
    const margin = selectViewMonthMargin(store.getState());
    expect(margin.status).toBe('ok');
    expect(todayOver(margin)).toBe(true);
    expect(shownStatus(margin)).toBe('warn');
    expect(todayOver({ ...margin, dr: 1 })).toBe(false);
  });
});

describe('DADOS-29: último dia e receita ainda não recebida', () => {
  it('no último dia diz que é a sobra do mês, não um valor para gastar hoje', async () => {
    await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: () => new Date(2026, 11, 31, 20), data: etapa4Data() }
    );
    expect(screen.getByText('Último dia do mês: sobram')).toBeInTheDocument();
    expect(screen.getByText(/não um valor para gastar hoje/)).toBeInTheDocument();
  });

  it('com receita a receber, mostra quanto daria hoje sem ela', async () => {
    await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      {
        now: DEC_15,
        data: etapa4Data({
          revenues: [
            revenue(),
            revenue({ id: 'rev_freela', name: 'Freela', baseAmount: 1200, paymentDay: 20 }),
          ],
        }),
      }
    );
    expect(
      screen.getByText(/ainda a receber, já contados acima\. Sem esse dinheiro, hoje/)
    ).toBeInTheDocument();
  });
});

describe('DADOS-33 / DADOS-41: primeiro dia de uso e dia 1 sem falsa economia', () => {
  it('sem gasto anotado, em 15/12, não diz "a menos que o previsto" nem "gastou menos"', async () => {
    const { container } = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
        onOpenCapture: vi.fn(),
      }),
      { now: DEC_15, data: etapa4Data({ variableExpenses: [] }) }
    );
    expect(screen.queryByText(/a menos que o previsto/)).toBeNull();
    expect(container.querySelector('.hero-foot')).not.toHaveTextContent('gastou menos');
    expect(container.querySelector('.hero-foot')).toHaveTextContent(/começou a anotar no dia 15/);
    expect(screen.getByRole('button', { name: 'Anotar o que já gastou' })).toBeInTheDocument();
  });

  it('no dia 1 não há "a menos que o previsto"', async () => {
    await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      {
        now: () => new Date(2027, 0, 1, 10),
        data: etapa4Data(),
      }
    );
    expect(screen.queryByText(/que o previsto/)).toBeNull();
  });
});

describe('DADOS-34: fixas acima das receitas: o mesmo rombo no herói e no menu', () => {
  it('o número grande é o "Falta no mês" da conta', async () => {
    const { container } = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: DEC_15, data: etapa4Data({ revenues: [revenue({ baseAmount: 1500 })] }) }
    );
    // Livre 1.500 − 1.650 = −150; com os gastos (450), faltam 600.
    expect(container.querySelector('.hero .amount')).toHaveTextContent('R$600,00');
    expect(container.querySelector('.hero .say')).toHaveTextContent(
      /maiores que as receitas em R\$\s150,00\. Com os gastos, faltam R\$\s600,00\./
    );
    expect(screen.getAllByText('Falta no mês').length).toBeGreaterThan(1);
  });
});

describe('TELAS-05 / USO-04: título de Hoje e blocos dizem o mês visto', () => {
  it('novembro "fechado", janeiro "previsão"; vencimentos e faturas com o mês', async () => {
    const { store } = await renderWithStore(
      createElement(TodayScreen, {
        onAddRevenue: vi.fn(),
        onOpenCards: vi.fn(),
        onOpenCommitments: vi.fn(),
      }),
      { now: DEC_15, data: etapa4Data({ cards: [card()] }) }
    );
    expect(
      screen.getByRole('heading', { level: 2, name: /^Hoje, terça, 15 de dezembro/ })
    ).toBeInTheDocument();
    act(() => store.actions.changeMonth(-1));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Novembro de 2026 · fechado' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'A pagar em novembro' })).toBeInTheDocument();
    act(() => store.actions.changeMonth(2));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Janeiro de 2027 · previsão' })
    ).toBeInTheDocument();
  });
});

describe('USO-19: Lançamentos vazio no computador não fala de "barra acima"', () => {
  it('manda usar Anotar gasto (o "Novo gasto" saiu, TELAS-09)', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      await renderWithStore(createElement(EntriesScreen), { now: DEC_15, data: {} });
      expect(
        screen.getByText('Nenhum gasto em dezembro ainda. Use Anotar gasto (Ctrl K).')
      ).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});

describe('USO-21: erros de importação em linguagem de gente', () => {
  it('JSON inválido e valor inválido numa conta fixa', () => {
    expect(importErrorText('arquivo: JSON inválido', NOT_A_BACKUP)).toBe(
      'Este arquivo não é um backup do Controle Financeiro. Nada foi alterado.'
    );
    expect(importErrorText('fixedExpenses[0].amount: número finito', NOT_A_BACKUP)).toBe(
      'O backup está com defeito (valor inválido numa conta fixa). Nada foi alterado.'
    );
  });
});

describe('USO-26: parcelamento aceita o total ou a parcela; mês de início preenchido', () => {
  it('total ÷ parcelas vira a parcela; o mês visto já vem no início', () => {
    const empty = createInstallmentEmptyForm('card_nu', '2026-12');
    expect(empty.startMonth).toBe('2026-12');
    expect(
      installmentValueOf({
        ...empty,
        valueMode: 'total',
        installmentValue: '3.000,00',
        totalInstallments: '10',
      })
    ).toBe(300);
    expect(
      installmentValueOf({
        ...empty,
        valueMode: 'parcela',
        installmentValue: '300',
        totalInstallments: '10',
      })
    ).toBe(300);
  });
});

describe('USO-28: "clique para mudar" no computador', () => {
  it('com mouse, a dica diz "clique"', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(pointer: fine)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      await renderWithStore(createElement(CaptureSheet, { open: true, onClose: () => {} }), {
        now: TODAY,
        data: { cards: [card()] },
      });
      fireEvent.change(screen.getByLabelText('O que você gastou'), {
        target: { value: 'mercado 30' },
      });
      expect(screen.getByText('Entendi assim (clique para mudar)')).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});

/* ---------------------------------------------------------------------------------------
 * Etapa 5 · Reorganizar as telas
 * ------------------------------------------------------------------------------------- */

describe('TELAS-25: resumo do menu lateral escondido em Hoje', () => {
  it('em Hoje o menu não repete a sobra; nas outras telas, sim', async () => {
    const props = { onNavigate: vi.fn() };
    const { unmount } = await renderWithStore(
      createElement(SideNav, { ...props, current: 'hoje' }),
      {
        now: TODAY,
        data: { revenues: [revenue()], fixedExpenses: [fixed()] },
      }
    );
    expect(screen.queryByText('Sobra do mês')).not.toBeInTheDocument();
    unmount();
    await renderWithStore(createElement(SideNav, { ...props, current: 'cartoes' }), {
      now: TODAY,
      data: { revenues: [revenue()], fixedExpenses: [fixed()] },
    });
    expect(screen.getByText('Sobra do mês')).toBeInTheDocument();
  });
});

const todayScreen = (over: Record<string, unknown> = {}) =>
  createElement(TodayScreen, {
    onAddRevenue: vi.fn(),
    onOpenCards: vi.fn(),
    onOpenCommitments: vi.fn(),
    ...over,
  });

describe('TELAS-04: Hoje com "Precisa de atenção" logo depois do herói, com ação na linha', () => {
  const data = () => ({
    revenues: [
      revenue(),
      revenue({
        id: 'rev_freela',
        name: 'Freela',
        baseAmount: 1200,
        paymentDay: 20,
        recurring: false,
        startMonth: '2026-12',
        endMonth: '2026-12',
      }),
    ],
    fixedExpenses: [
      fixed({ id: 'fix_luz', name: 'Luz', amount: 180, dueDay: 18 }),
      fixed({
        id: 'fix_net',
        name: 'Netflix',
        amount: 39.9,
        dueDay: 10,
        paymentMethod: 'cartao',
        card: 'card_nu',
      }),
    ],
    cards: [nubankCard({ createdOn: '2026-12-01' }), santanderCard()],
    variableExpenses: [
      variable({ card: 'card_san', amount: 200, date: '2026-11-25', monthKey: '2026-11' }),
    ],
  });

  it('mesma ordem no celular: herói, atenção, mapa, conta do mês, categorias', async () => {
    const { container } = await renderWithStore(todayScreen(), { now: DEC_15, data: data() });
    const order = Array.from(
      container.querySelectorAll('.hero, .attention, .map, .account, .cat-summary')
    ).map((element) => element.className.split(' ')[0]);
    expect(order).toEqual(['hero', 'attention', 'map', 'account', 'cat-summary']);
  });

  it('fatura vencida com "Paguei" (e Desfazer), conta com o círculo; conta no cartão não aparece solta', async () => {
    const { store } = await renderWithStore(
      createElement(Fragment, null, todayScreen(), createElement(ToastHost)),
      { now: DEC_15, data: data() }
    );
    const attention = screen.getByRole('region', { name: 'Precisa de atenção' });
    const rows = within(attention).getAllByRole('button', { name: /^(Fatura|Luz|Freela)/ });
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^10Fatura Santander de dezembroSantanderVencida há 5 dias/),
      expect.stringMatching(/^18LuzVence em 3 dias, dia 18/),
      expect.stringMatching(/^Freela.*Cai em 5 dias, dia 20\+ R\$/),
      expect.stringMatching(/^20Fatura NubankNubankFecha em 5 dias/),
    ]);
    expect(within(attention).queryByText('Netflix')).not.toBeInTheDocument();

    fireEvent.click(
      within(attention).getByRole('button', { name: /^Paguei: Fatura Santander de dezembro/ })
    );
    expect(
      store
        .getState()
        .data.monthOverrides.some(
          (item) => item.type === 'cardBillPayment' && item.itemId === 'card_san' && item.paid
        )
    ).toBe(true);
    expect(within(attention).queryByText(/Fatura Santander/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(within(attention).getByText('Fatura Santander de dezembro')).toBeInTheDocument();

    fireEvent.click(within(attention).getByRole('button', { name: 'Marcar como paga: Luz' }));
    expect(within(attention).queryByText('Luz')).not.toBeInTheDocument();
  });
});

describe('TELAS-06: um só "Por categoria", com legenda, em Hoje e em Lançamentos', () => {
  it('Hoje: tudo do mês, com nome e valor de cada categoria (top 5 e "ver todas")', async () => {
    await renderWithStore(todayScreen(), { now: DEC_15, data: etapa4Data() });
    const block = screen.getByRole('region', { name: 'Por categoria' });
    expect(
      within(block).getByText('Tudo do mês: contas fixas, parcelas e gastos')
    ).toBeInTheDocument();
    expect(within(block).getByText('Aluguel')).toBeInTheDocument();
    expect(within(block).getByText('R$ 1.650,00')).toBeInTheDocument();
    expect(within(block).getByRole('img').getAttribute('aria-label')).toMatch(
      /Aluguel R\$\s1\.650,00/
    );
  });

  it('Lançamentos usa o mesmo bloco, só com os gastos do dia a dia', async () => {
    await renderWithStore(createElement(EntriesScreen), { now: DEC_15, data: etapa4Data() });
    const block = screen.getByRole('region', { name: 'Por categoria' });
    expect(
      within(block).getByText('Só os gastos do dia a dia (sem contas fixas nem parcelas)')
    ).toBeInTheDocument();
    expect(within(block).queryByText('Aluguel')).not.toBeInTheDocument();
  });
});

describe('TELAS-11: "Adicionar receita" de Hoje abre por cima de Hoje e volta para ele', () => {
  it('salvar mostra o Hoje já calculado, sem ir para Contas do mês', async () => {
    window.location.hash = '#/hoje';
    await renderWithStore(createElement(App), { now: DEC_15, data: { fixedExpenses: [fixed()] } });
    // O herói vem primeiro; o roteiro "Comece por aqui" (USO-25) repete o botão.
    fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar receita' }))[0]);
    const dialog = screen.getByRole('dialog', { name: 'Nova receita' });
    fireEvent.change(within(dialog).getByLabelText('Nome'), { target: { value: 'Salário' } });
    fireEvent.change(within(dialog).getByLabelText('Valor'), { target: { value: '5000' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar receita' }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#/hoje');
    expect(screen.getByText(/^Pode gastar hoje$/)).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });
});

describe('TELAS-22: cabeçalho do dia em Lançamentos numa linha, barra só nos dias acima', () => {
  it('título e total no mesmo cabeçalho; barra só no dia que passou do plano', async () => {
    const { container } = await renderWithStore(createElement(EntriesScreen), {
      now: DEC_15,
      data: etapa4Data(),
    });
    const heads = Array.from(container.querySelectorAll('.day-card'));
    heads.forEach((day) => {
      const head = day.querySelector('.day-head');
      expect(head?.querySelector('h3')).not.toBeNull();
      expect(head?.querySelector('.tot')).not.toBeNull();
    });
    const withBar = heads.filter((day) => day.querySelector('.day-bar'));
    expect(withBar.map((day) => day.classList.contains('over'))).toEqual([true]);
    expect(
      screen.getByRole('region', { name: /sábado, 5/i }).querySelector('.day-bar')
    ).not.toBeNull();
  });
});

describe('TELAS-09 / USO-07 / DADOS-39: Anotar é a única porta; o formulário usa os mesmos padrões', () => {
  it('"preencher campo a campo" leva o que a frase disse, nos padrões do Anotar (Pix, hoje)', async () => {
    const onManual = vi.fn();
    await renderWithStore(
      createElement(CaptureSheet, { open: true, onClose: () => {}, onManual }),
      {
        now: DEC_15,
        data: { cards: [card()] },
      }
    );
    fireEvent.change(screen.getByLabelText('O que você gastou'), {
      target: { value: 'farmácia 45,90' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'preencher campo a campo' }));
    expect(onManual).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Farmácia',
        amount: 45.9,
        date: '2026-12-15',
        category: 'saude',
        paymentMethod: 'pix',
        card: null,
      })
    );
  });

  it('formulário sem "Situação"; categoria pelo nome; cartão grava a pagar, Pix já pago', async () => {
    const { store } = await renderWithStore(
      createElement(ExpenseCreateModal, {
        prefill: {
          name: '',
          amount: null,
          date: '2026-12-15',
          category: 'outro',
          paymentMethod: 'pix',
          card: null,
        },
        onClose: () => {},
        suggestCategory: suggestExpenseCategory,
      }),
      { now: DEC_15, data: { cards: [card()] } }
    );
    const dialog = screen.getByRole('dialog', { name: 'Novo gasto' });
    expect(within(dialog).queryByLabelText('Situação')).not.toBeInTheDocument();
    expect((within(dialog).getByLabelText('Pagamento') as HTMLSelectElement).value).toBe('pix');
    fireEvent.change(within(dialog).getByLabelText('Descrição'), { target: { value: 'Farmácia' } });
    expect((within(dialog).getByLabelText('Categoria') as HTMLSelectElement).value).toBe('saude');
    fireEvent.change(within(dialog).getByLabelText('Valor'), { target: { value: '45,90' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar gasto' }));
    });
    expect(store.getState().data.variableExpenses[0]).toMatchObject({
      name: 'Farmácia',
      category: 'saude',
      paymentMethod: 'pix',
      card: null,
      paid: true,
    });
  });

  it('DADOS-39: o "pago" do gasto vem da forma de pagamento, não de um campo', () => {
    const base = {
      name: 'Tênis',
      amount: '399,90',
      date: '2026-12-12',
      category: 'compras',
      card: 'card_inter',
      notes: '',
    };
    expect(
      buildVariableExpensePayload({ ...base, paymentMethod: 'cartao', paid: 'true' }, '2026-12')
        ?.paid
    ).toBe(false);
    expect(buildVariableExpensePayload({ ...base, paymentMethod: 'pix' }, '2026-12')?.paid).toBe(
      true
    );
  });
});

// ---------------------------------------------------------------------------------------
// Etapa 5 · Contas do mês
// ---------------------------------------------------------------------------------------

/** 15/12: Salário (recebido? não), Freela dia 20, Luz no boleto, Netflix e Notebook no Nubank. */
const contasData = (extra: Partial<FinanceData> = {}): Partial<FinanceData> => ({
  cards: [nubankCard()],
  revenues: [
    revenue(),
    revenue({ id: 'rev_freela', name: 'Freela', baseAmount: 1200, paymentDay: 20 }),
  ],
  fixedExpenses: [
    fixed({ id: 'fix_luz', name: 'Luz', amount: 180, dueDay: 18, category: 'casa' }),
    fixed({
      id: 'fix_netflix',
      name: 'Netflix',
      amount: 39.9,
      dueDay: 8,
      paymentMethod: 'cartao',
      card: 'card_nu',
    }),
  ],
  installments: [installment()],
  ...extra,
});

const openContas = async (data: Partial<FinanceData> = contasData()) => {
  window.history.replaceState(null, '', '/#/compromissos');
  const result = await renderWithStore(createElement(App), { now: DEC_15, data });
  await screen.findByRole('heading', { name: 'Contas do mês', level: 2 });
  return result;
};

const withDesktop = async (run: () => Promise<void>) => {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  try {
    await run();
  } finally {
    window.matchMedia = original;
  }
};

describe('Etapa 5 · Contas do mês', () => {
  it('TELAS-21: a aba se chama "Contas do mês" e o cabeçalho tem "Nova conta", que pergunta o tipo', async () => {
    await openContas();
    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    const chooser = screen.getByRole('dialog', { name: 'Nova conta' });
    fireEvent.click(within(chooser).getByRole('button', { name: /^Receita/ }));
    expect(screen.getByRole('dialog', { name: 'Nova receita' })).toBeInTheDocument();
  });

  it('TELAS-03: abrir uma conta não muda a ordem dos grupos; o detalhe fica à direita', async () => {
    await withDesktop(async () => {
      await openContas();
      const groups = () =>
        screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'));
      const before = groups();
      fireEvent.click(screen.getByRole('button', { name: /^Luz/ }));
      expect(groups().filter((name) => !name?.startsWith('Resumo'))).toEqual(
        before.filter((name) => !name?.startsWith('Resumo'))
      );
      const detail = screen.getByRole('complementary', { name: 'Luz' });
      expect(detail.closest('.cboard-side')).not.toBeNull();
    });
  });

  it('TELAS-07: fixa e parcela no cartão ficam em "No cartão", sem círculo, com "ver fatura"', async () => {
    await openContas();
    const onCard = screen.getByRole('region', { name: 'No cartão, 2' });
    expect(within(onCard).getByText('Netflix')).toBeInTheDocument();
    expect(within(onCard).getByText('Notebook')).toBeInTheDocument();
    expect(within(onCard).queryByRole('button', { name: /Marcar como pag/ })).toBeNull();
    fireEvent.click(within(onCard).getByRole('button', { name: 'Ver fatura do Nubank' }));
    expect(window.location.hash).toContain('#/cartoes');
    expect(window.location.hash).toContain('cartao=card_nu');
  });

  it('TELAS-23: resumo único com entra, sai, falta pagar e falta receber', async () => {
    await openContas();
    const summary = screen.getByRole('region', { name: 'Resumo de dezembro' });
    const tile = (label: string) => within(summary).getByText(label).parentElement;
    expect(tile('Entra')).toHaveTextContent('R$ 8.700,00');
    // Luz 180 + Netflix 39,90 + Notebook 350.
    expect(tile('Sai')).toHaveTextContent('R$ 569,90');
    expect(tile('Falta pagar')).toHaveTextContent('R$ 180,00');
    expect(tile('Falta receber')).toHaveTextContent('R$ 8.700,00');
    // As do cartão ficam fora da contagem de pagas.
    expect(
      screen.getByText('0 de 1 contas pagas à parte · 2 na fatura do cartão')
    ).toBeInTheDocument();
  });

  it('TELAS-24: o que já foi pago sai de "A pagar" e fica em "Pagas e recebidas", recolhido', async () => {
    await openContas();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como pago: Luz' }));
    const done = screen.getByRole('region', { name: 'Pagas e recebidas, 1' });
    expect(within(done).queryByText('Luz')).toBeNull();
    fireEvent.click(within(done).getByRole('button', { name: 'mostrar 1' }));
    expect(within(done).getByText('Luz')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'A pagar e a receber, 2' })).toBeInTheDocument();
  });

  it('TELAS-08: o filtro anda com as setas e cada tipo mostra só o seu', async () => {
    await openContas();
    const all = screen.getByRole('tab', { name: /Tudo/ });
    all.focus();
    fireEvent.keyDown(all, { key: 'ArrowRight' });
    const fixas = screen.getByRole('tab', { name: /Fixas/ });
    expect(fixas).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(fixas);
    expect(screen.queryByText('Notebook')).toBeNull();
    expect(screen.getByRole('button', { name: 'Adicionar conta fixa' })).toBeInTheDocument();
    fireEvent.keyDown(fixas, { key: 'ArrowLeft' });
    fireEvent.keyDown(screen.getByRole('tab', { name: /Tudo/ }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: /Receitas/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('USO-13 / DADOS-38: corrigir o valor da receita no detalhe, com Enter e "só este mês"', async () => {
    const { store } = await openContas();
    fireEvent.click(screen.getByRole('button', { name: /^Freela/ }));
    const sheet = screen.getByRole('dialog', { name: 'Freela' });
    const input = within(sheet).getByLabelText('Valor em dezembro');
    fireEvent.change(input, { target: { value: '1.350,00' } });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Só em dezembro' }));
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(store.getState().data.monthOverrides).toEqual([
      expect.objectContaining({
        type: 'revenueAmount',
        itemId: 'rev_freela',
        monthKey: '2026-12',
        amount: 1350,
      }),
    ]);
    expect(
      store.getState().data.revenues.find((item) => item.id === 'rev_freela')?.baseAmount
    ).toBe(1200);
  });

  it('USO-13: "de dezembro em diante" não reescreve os meses passados', async () => {
    const { store } = await openContas();
    fireEvent.click(screen.getByRole('button', { name: /^Luz/ }));
    const sheet = screen.getByRole('dialog', { name: 'Luz' });
    const input = within(sheet).getByLabelText('Valor em dezembro');
    fireEvent.change(input, { target: { value: '200,00' } });
    expect(within(sheet).getByRole('radio', { name: 'De dezembro em diante' })).toBeChecked();
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    const luz = store.getState().data.fixedExpenses.filter((item) => item.name === 'Luz');
    expect(luz).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'fix_luz', amount: 180, endMonth: '2026-11' }),
        expect.objectContaining({ amount: 200, startMonth: '2026-12' }),
      ])
    );
  });
});

describe('Etapa 5 · Cartões', () => {
  it('TELAS-10: a fatura vencida tem "Paguei R$ X" no próprio cartão, sem abrir nada', async () => {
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
    const pay = within(santander).getByRole('button', {
      name: /^Paguei R\$\s200,00: fatura de dezembro do Santander$/,
    });
    expect(pay).toHaveTextContent(/^Paguei R\$\s200,00$/);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(pay);
    expect(selectCardProjections(store.getState())[0].earlier).toHaveLength(0);
    expect(within(santander).queryByRole('button', { name: /^Paguei a fatura/ })).toBeNull();
  });

  it('TELAS-10: no computador, lista à esquerda e a mais urgente já aberta à direita', async () => {
    await withDesktop(async () => {
      await renderWithStore(createElement(CardsScreen), {
        now: DEC_15,
        data: { cards: [nubankCard(), santanderCard()] },
      });
      const list = screen.getByRole('list', { name: 'Seus cartões' });
      expect(within(list).getAllByRole('article')).toHaveLength(2);
      const first = within(list).getAllByRole('article')[0];
      const name = first.querySelector('h3')?.textContent ?? '';
      expect(screen.getByRole('complementary', { name: `Fatura do ${name}` })).toBeInTheDocument();
      expect(
        within(first).getByRole('button', { name: `Ver a fatura do ${name}` })
      ).toHaveAttribute('aria-pressed', 'true');
      // Abrir sozinho não rouba o foco da página.
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('TELAS-10: duas faturas do mesmo mês não ganham dois botões iguais', async () => {
    await renderWithStore(createElement(CardsScreen, { focusCardId: 'card_san' }), {
      now: JAN_1,
      data: {
        cards: [santanderCard({ dueDay: 28, closingDay: 1 })],
        variableExpenses: [
          variable({ card: 'card_san', amount: 100, date: '2026-11-20', monthKey: '2026-11' }),
          variable({
            id: 'v2',
            card: 'card_san',
            amount: 50,
            date: '2026-12-20',
            monthKey: '2026-12',
          }),
        ],
      },
    });
    const bill = screen.getByRole('dialog', { name: 'Fatura do Santander' });
    const labels = within(bill)
      .getAllByRole('button')
      .map((button) => button.textContent ?? '')
      .filter((text) => text.startsWith('Paguei'));
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe('Etapa 7 · Conforto do dia a dia', () => {
  const tenis = installment({
    id: 'inst_tenis',
    name: 'Tênis',
    totalInstallments: 3,
    installmentValue: 133.3,
    startMonth: '2026-12',
    category: 'vestuario',
  });

  it('DADOS-36 / USO-10: a parcela do mês aparece com "1/3" e não entra em dobro nos dias', async () => {
    const onOpenCommitment = vi.fn();
    const { store, container } = await renderWithStore(
      createElement(EntriesScreen, { onOpenCommitment }),
      {
        now: DEC_15,
        data: etapa4Data({ cards: [card()], installments: [tenis] }),
      }
    );
    const section = screen.getByRole('region', { name: 'Parcelas de dezembro' });
    const row = within(section).getByRole('button', { name: /Tênis/ });
    expect(row).toHaveTextContent('1/3');
    expect(row).toHaveTextContent('R$ 133,30');
    // O topo e os dias continuam só com os gastos do dia a dia.
    expect(screen.getByText('2 gastos em dezembro: R$ 450,00')).toBeInTheDocument();
    const dayTotals = Array.from(container.querySelectorAll('.day-card:not(.parcels) .tot b')).map(
      (node) => node.textContent?.replace(/\s/g, ' ')
    );
    expect(dayTotals).toEqual(['R$ 300,00', 'R$ 150,00']);
    // A régua do mês (V) continua sem a parcela: ela está em P.
    const margin = selectViewMonthMargin(store.getState());
    expect(margin.V).toBe(450);
    expect(margin.P).toBeCloseTo(133.3);
    fireEvent.click(row);
    const sheet = screen.getByRole('dialog', { name: 'Tênis' });
    expect(within(sheet).getByText('1 de 3')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ver em Contas do mês' }));
    expect(onOpenCommitment).toHaveBeenCalledWith('inst_tenis');
  });

  it('USO-11: busca pelo nome, filtro por cartão e por categoria (tocando no "Por categoria")', async () => {
    await renderWithStore(createElement(EntriesScreen), {
      now: DEC_15,
      data: etapa4Data({
        cards: [card(), card({ id: 'card_inter', name: 'Inter' })],
        variableExpenses: [
          variable({
            id: 'v1',
            name: 'Mercado',
            amount: 150,
            date: '2026-12-02',
            category: 'mercado',
          }),
          variable({ id: 'v2', name: 'Água', amount: 12, date: '2026-12-05', card: 'card_inter' }),
          variable({
            id: 'v3',
            name: 'Uber',
            amount: 30,
            date: '2026-12-05',
            category: 'transporte',
          }),
        ],
      }),
    });
    const names = () =>
      Array.from(document.querySelectorAll('.day-card .row-main b')).map(
        (node) => node.textContent
      );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar gasto pelo nome' }), {
      target: { value: 'agua' },
    });
    expect(names()).toEqual(['Água']);
    expect(screen.getByRole('status')).toHaveTextContent('Com estes filtros: R$ 12,00');
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Cartão' }), {
      target: { value: 'card_inter' },
    });
    expect(names()).toEqual(['Água']);
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    const pick = screen.getByRole('button', { name: /^Ver só Transporte/ });
    fireEvent.click(pick);
    expect(pick).toHaveAttribute('aria-pressed', 'true');
    expect(names()).toEqual(['Uber']);
    fireEvent.click(pick);
    expect(names()).toHaveLength(3);
  });

  it('USO-15: corrigir um gasto em 2 toques: foco no valor, salvar e Esc fecha o detalhe', async () => {
    await withDesktop(async () => {
      await renderWithStore(createElement(EntriesScreen), { now: DEC_15, data: etapa4Data() });
      fireEvent.click(screen.getByRole('button', { name: /Jantar/ }));
      const panel = screen.getByRole('complementary', { name: 'Jantar' });
      fireEvent.click(within(panel).getByRole('button', { name: 'Editar' }));
      const dialog = screen.getByRole('dialog', { name: 'Editar gasto' });
      expect(document.activeElement).toBe(within(dialog).getByLabelText('Valor'));
      fireEvent.change(within(dialog).getByLabelText('Valor'), { target: { value: '280' } });
      await act(async () => {
        fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      act(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        fireEvent.keyDown(document.body, { key: 'Escape' });
      });
      expect(screen.queryByRole('complementary', { name: 'Jantar' })).toBeNull();
      // "E" abre Editar do gasto aberto.
      fireEvent.click(screen.getByRole('button', { name: /Jantar/ }));
      act(() => {
        fireEvent.keyDown(document.body, { key: 'e' });
      });
      expect(screen.getByRole('dialog', { name: 'Editar gasto' })).toBeInTheDocument();
    });
  });

  it('USO-23: "Copiar link" avisa antes e depois que quem tiver o link vê tudo; as dicas aparecem', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    window.location.hash = '#/hoje';
    await renderWithStore(createElement(App), { now: DEC_15, data: etapa4Data() });
    fireEvent.click(screen.getAllByRole('button', { name: /^Mais opções/ })[0]);
    const link = screen.getByRole('menuitem', { name: /Copiar link para outro aparelho/ });
    expect(link).toHaveTextContent('Quem tiver o link vê todos os seus dados');
    expect(screen.getByRole('menuitem', { name: /Restaurar backup/ })).toHaveTextContent(
      'Troca os dados daqui pelos do arquivo .json'
    );
    await act(async () => {
      fireEvent.click(link);
    });
    expect(writeText).toHaveBeenCalled();
    expect(await screen.findByText(/não envie para ninguém/)).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });

  it('USO-22: baixar o backup confirma com aviso e guarda o dia; o menu lembra depois de 30 dias', async () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    window.location.hash = '#/hoje';
    const old = new Date(2026, 9, 1, 12);
    const { store } = await renderWithStore(createElement(App), {
      now: DEC_15,
      data: etapa4Data({
        meta: { schemaVersion: 7, createdAt: old.toISOString(), lastResetAt: null },
      }),
    });
    const menuButton = screen.getAllByRole('button', { name: /^Mais opções/ })[0];
    expect(menuButton).toHaveAccessibleName(/faz tempo que você não baixa um backup/);
    fireEvent.click(menuButton);
    const download = screen.getByRole('menuitem', { name: /Baixar backup/ });
    expect(download).toHaveTextContent('Você ainda não baixou um backup');
    await act(async () => {
      fireEvent.click(download);
    });
    expect(click).toHaveBeenCalled();
    expect(
      await screen.findByText(/Backup baixado: controle-financeiro-backup-2026-12-15\.json/)
    ).toBeInTheDocument();
    expect(store.getState().data.settings.lastBackupAt).toBe('2026-12-15');
    expect(screen.getAllByRole('button', { name: /^Mais opções/ })[0]).toHaveAccessibleName(
      'Mais opções'
    );
    click.mockRestore();
    window.history.replaceState(null, '', '/');
  });

  it('USO-22: o dia do último backup vai no backup e volta dele; backups antigos abrem iguais', () => {
    const data = { ...emptyFinanceData(), variableExpenses: [variable()] };
    const withDay = buildExportData({
      ...data,
      settings: { theme: 'light', lastBackupAt: '2026-11-02' },
    });
    expect(buildFinanceDataFromBackup(withDay).settings).toEqual({
      theme: 'light',
      lastBackupAt: '2026-11-02',
    });
    const oldBackup = buildExportData(data);
    expect(buildFinanceDataFromBackup(oldBackup).settings).toEqual({ theme: 'light' });
    expect(validateBackup(oldBackup).ok).toBe(true);
    const status = backupStatus(
      { ...data, settings: { theme: 'light', lastBackupAt: '2026-11-02' } },
      '2026-12-15'
    );
    expect(status).toEqual({ hint: 'Último backup há 43 dias', due: true });
    expect(
      backupStatus(
        { ...data, settings: { theme: 'light', lastBackupAt: '2026-12-05' } },
        '2026-12-15'
      ).due
    ).toBe(false);
  });

  it('USO-24: teclas 1–4 trocam de tela e ← → mudam o mês, só fora de campos; a lista está no menu', async () => {
    await withDesktop(async () => {
      window.location.hash = '#/hoje';
      const { store } = await renderWithStore(createElement(App), {
        now: DEC_15,
        data: etapa4Data(),
      });
      act(() => {
        fireEvent.keyDown(document.body, { key: '2' });
      });
      expect(window.location.hash).toBe('#/lancamentos');
      act(() => {
        fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
      });
      expect(store.getState().viewMonth).toBe('2026-11');
      act(() => {
        fireEvent.keyDown(document.body, { key: 'ArrowRight' });
      });
      expect(store.getState().viewMonth).toBe('2026-12');
      // Dentro de um campo de texto, as teclas são do campo.
      const search = await screen.findByRole('searchbox', { name: 'Buscar gasto pelo nome' });
      act(() => {
        fireEvent.keyDown(search, { key: '4' });
        fireEvent.keyDown(search, { key: 'ArrowLeft' });
      });
      expect(window.location.hash).toBe('#/lancamentos');
      expect(store.getState().viewMonth).toBe('2026-12');
      fireEvent.click(screen.getAllByRole('button', { name: /^Mais opções/ })[0]);
      fireEvent.click(screen.getByRole('menuitem', { name: /Atalhos do teclado/ }));
      const dialog = screen.getByRole('dialog', { name: 'Atalhos do teclado' });
      expect(dialog).toHaveTextContent('Mês anterior e próximo mês');
      expect(dialog).toHaveTextContent('Ctrl K');
      window.history.replaceState(null, '', '/');
    });
  });

  it('USO-25: app vazio com "Comece por aqui": 4 passos, cada um com botão e marcado quando feito', async () => {
    window.localStorage.removeItem('cf.startGuideHidden');
    window.location.hash = '#/hoje';
    await renderWithStore(createElement(App), { now: DEC_15, data: { revenues: [revenue()] } });
    const guide = screen.getByRole('region', { name: 'Comece por aqui' });
    expect(guide).toHaveTextContent('1 de 4 feitos');
    const steps = within(guide).getAllByRole('listitem');
    expect(steps.map((step) => step.querySelector('b')?.textContent)).toEqual([
      'Quanto entra no mês',
      'Contas fixas',
      'Cartões de crédito',
      'Anote um gasto',
    ]);
    expect(steps[0]).toHaveTextContent('Feito');
    expect(within(steps[0]).queryByRole('button')).toBeNull();
    fireEvent.click(within(steps[1]).getByRole('button', { name: 'Adicionar conta fixa' }));
    expect(await screen.findByRole('dialog', { name: 'Nova conta fixa' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/compromissos');
    // Sem cartão, a conta fixa diz como pagar no cartão.
    expect(screen.getByText(/Cadastre o cartão em Cartões/)).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });

  it('USO-29: telas vazias sem zeros que não informam', async () => {
    window.location.hash = '#/hoje';
    await renderWithStore(createElement(App), { now: DEC_15, data: {} });
    expect(screen.queryByText('O que já sabemos')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Por categoria' })).toBeNull();
    expect(screen.queryByText(/− R\$\s0,00/)).toBeNull();
    await act(async () => {
      window.location.hash = '#/lancamentos';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByText(/Nenhum gasto em dezembro/)).toBeInTheDocument();
    expect(screen.queryByText(/0 gastos/)).toBeNull();
    await act(async () => {
      window.location.hash = '#/contas';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByText(/Nada cadastrado ainda/)).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Falta pagar')).toBeNull();
    await act(async () => {
      window.location.hash = '#/cartoes';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('button', { name: 'Adicionar cartão' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cartão' })).toBeNull();
    window.history.replaceState(null, '', '/');
  });
});

// ---------------------------------------------------------------------------------------
// Etapa 6 · Celular, teclado e leitor de tela
// (as regras de layout — TELAS-13, 14, 15, 16 e 27 — estão em src/styles/responsiveCss.test.ts)
// ---------------------------------------------------------------------------------------

const settle = (ms = 80) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

function ScopeHarness() {
  const [scope, setScope] = useState<EditScope>('forward');
  return createElement(ScopeField, {
    choice: { month: '2026-12', monthOnlyAllowed: true },
    scope,
    onChange: setScope,
    labels: {
      label: 'Vale a partir de quando?',
      month: () => 'Só em dezembro',
      forward: () => 'De dezembro em diante',
      monthHint: () => '',
      forwardHint: () => '',
      forwardOnlyHint: () => '',
    },
  });
}

describe('Etapa 6 · Celular, teclado e leitor de tela', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('TELAS-26: com um formulário aberto, o app de fundo fica inerte e escondido do leitor de tela', async () => {
    await openContas();
    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    fireEvent.click(screen.getByRole('button', { name: /^Conta fixa/ }));
    const dialog = screen.getByRole('dialog', { name: 'Nova conta fixa' });
    // O diálogo fica direto no <body>, fora do app.
    expect(dialog.closest('.modal-bg')?.parentElement).toBe(document.body);
    const heading = screen.getByRole('heading', { name: 'Contas do mês', hidden: true });
    const app = heading.closest('[inert]');
    expect(app).not.toBeNull();
    expect(app).toHaveAttribute('aria-hidden', 'true');
    // As abas e o "Anotar gasto" de fundo não aparecem para o leitor de tela.
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(heading.closest('[inert]')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument();
  });

  it('TELAS-20 / DADOS-37: Voltar com um formulário aberto fecha só o diálogo; com texto, o primeiro Voltar avisa', async () => {
    await openContas();
    const hash = window.location.hash;
    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    fireEvent.click(screen.getByRole('button', { name: /^Conta fixa/ }));
    const dialog = screen.getByRole('dialog', { name: 'Nova conta fixa' });
    const name = within(dialog).getByRole('textbox', { name: /Nome/ });
    fireEvent.change(name, { target: { value: 'Rascunho' } });
    await act(async () => {
      window.history.back();
    });
    await settle();
    expect(screen.getByRole('dialog', { name: 'Nova conta fixa' })).toBeInTheDocument();
    expect(name).toHaveValue('Rascunho');
    expect(screen.getByText(/Voltar de novo fecha sem salvar/)).toBeInTheDocument();
    await act(async () => {
      window.history.back();
    });
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.location.hash).toBe(hash);
    expect(screen.getByRole('heading', { name: 'Contas do mês', level: 2 })).toBeInTheDocument();
  });

  it('TELAS-20: sem nada digitado, um Voltar fecha o diálogo e não troca de tela', async () => {
    await openContas();
    const hash = window.location.hash;
    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      window.history.back();
    });
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.location.hash).toBe(hash);
  });

  it('TELAS-17: depois de excluir um gasto, o foco vai para a linha seguinte (não para o início da página)', async () => {
    await renderWithStore(createElement(EntriesScreen), { now: DEC_15, data: etapa4Data() });
    fireEvent.click(screen.getByRole('button', { name: /Jantar/ }));
    const sheet = screen.getByRole('dialog', { name: 'Jantar' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Excluir' }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));
    });
    await settle();
    expect(screen.queryByText('Jantar')).toBeNull();
    const active = document.activeElement as HTMLElement;
    expect(active).not.toBe(document.body);
    expect(active).toHaveClass('row-main');
  });

  it('TELAS-17: marcar como pago não joga o foco para o início da página', async () => {
    await openContas();
    const circle = screen.getByRole('button', { name: 'Marcar como pago: Luz' });
    circle.focus();
    fireEvent.click(circle);
    await settle();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.closest('main')).not.toBeNull();
  });

  it('TELAS-17: fechar um diálogo aberto sem foco em nada leva o foco ao conteúdo, não ao <body>', async () => {
    await openContas();
    (document.activeElement as HTMLElement | null)?.blur();
    act(() => {
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    });
    expect(await screen.findByRole('dialog', { name: 'Anotar gasto' })).toBeInTheDocument();
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    await settle();
    expect(document.activeElement).toBe(document.getElementById('conteudo'));
  });

  it('TELAS-28: o grupo "só este mês / em diante" anda com as setas, Home e End, e o foco vai junto', () => {
    render(createElement(ScopeHarness));
    const forward = screen.getByRole('radio', { name: 'De dezembro em diante' });
    const month = screen.getByRole('radio', { name: 'Só em dezembro' });
    expect(forward).toHaveAttribute('tabindex', '0');
    expect(month).toHaveAttribute('tabindex', '-1');
    forward.focus();
    fireEvent.keyDown(forward, { key: 'Home' });
    expect(month).toHaveAttribute('aria-checked', 'true');
    expect(document.activeElement).toBe(month);
    fireEvent.keyDown(month, { key: 'End' });
    expect(document.activeElement).toBe(forward);
    fireEvent.keyDown(forward, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(month);
  });

  it('TELAS-28: as abas de Contas do mês respondem a Home e End', async () => {
    await openContas();
    const all = screen.getByRole('tab', { name: /Tudo/ });
    all.focus();
    fireEvent.keyDown(all, { key: 'End' });
    const receitas = screen.getByRole('tab', { name: /Receitas/ });
    expect(receitas).toHaveAttribute('aria-selected', 'true');
    expect(receitas).toHaveAttribute('tabindex', '0');
    expect(document.activeElement).toBe(receitas);
    fireEvent.keyDown(receitas, { key: 'Home' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Tudo/ }));
  });

  it('TELAS-29: campo com erro fica inválido e ligado à mensagem; obrigatórios marcados', async () => {
    await openContas();
    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    fireEvent.click(screen.getByRole('button', { name: /^Conta fixa/ }));
    const dialog = screen.getByRole('dialog', { name: 'Nova conta fixa' });
    const name = within(dialog).getByRole('textbox', { name: /Nome/ });
    expect(name).toBeRequired();
    expect(within(dialog).getByRole('textbox', { name: /Valor/ })).toBeRequired();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar conta fixa' }));
    expect(document.activeElement).toBe(name);
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Escreva um nome.');
    fireEvent.change(name, { target: { value: 'Plano' } });
    expect(name).not.toHaveAttribute('aria-invalid');
    expect(name).not.toHaveAttribute('aria-describedby');
  });

  it('TELAS-30: o mapa do mês diz o dia e o valor de cada barra e leva ao dia em Lançamentos', () => {
    const daily = new Array(31).fill(0);
    daily[11] = 399.9;
    daily[14] = 42;
    const onOpenDay = vi.fn();
    const { container } = render(
      createElement(MonthMap, { daily, plan: 191.62, day: 15, monthKey: '2026-12', onOpenDay })
    );
    const slider = screen.getByRole('slider', { name: 'Mapa do mês' });
    expect(slider).toHaveAttribute('aria-valuenow', '15');
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^Terça-feira, 15: R\$\s42,00, dentro do plano$/)
    );
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^Sábado, 12: R\$\s399,90, acima do plano$/)
    );
    // Cada barra que passou tem a dica com o dia e o valor.
    expect(container.querySelectorAll('.map-bar')[11]).toHaveAttribute(
      'title',
      expect.stringMatching(/Sábado, 12 · R\$\s399,90/)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ver o dia em Lançamentos' }));
    expect(onOpenDay).toHaveBeenCalledWith('2026-12-12');
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider).toHaveAttribute('aria-valuenow', '1');
    // Dia sem gasto: não há o que abrir.
    expect(screen.queryByRole('button', { name: 'Ver o dia em Lançamentos' })).toBeNull();
  });

  it('TELAS-31: marcar como pago e salvar um formulário anunciam o resultado para o leitor de tela', async () => {
    await openContas();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como pago: Luz' }));
    await settle();
    expect(lastAnnouncement()).toBe('Luz: Pago.');
    const region = document.querySelector('[data-announcer]');
    expect(region).toHaveAttribute('aria-live', 'polite');
    // Fora do app: continua sendo lido quando um diálogo deixa o app inerte.
    expect(region?.parentElement).toBe(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    fireEvent.click(screen.getByRole('button', { name: /^Conta fixa/ }));
    const dialog = screen.getByRole('dialog', { name: 'Nova conta fixa' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Nome/ }), {
      target: { value: 'Plano' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Valor/ }), {
      target: { value: '200' },
    });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar conta fixa' }));
    });
    await settle();
    expect(lastAnnouncement()).toBe('Salvo: Plano.');
  });
});
