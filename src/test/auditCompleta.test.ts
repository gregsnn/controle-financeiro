import { fireEvent, render, screen } from '@testing-library/react';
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
