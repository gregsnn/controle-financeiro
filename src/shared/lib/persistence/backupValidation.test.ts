import { renderHook, waitFor } from '@testing-library/react';
import type { SetStateAction } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHashImport } from '../../../app/hooks/useHashImport';
import { createActions } from '../../domain/actionFactory';
import type { FinanceState } from '../../domain/types';
import { BackupValidationError, importFinanceBackupFile, validateBackup } from './backupValidation';
import { encodeStateToHash, type ExportData } from './exportData';

function backup(overrides: Partial<ExportData['data']> = {}): ExportData {
  return {
    version: 2,
    exportedAt: '2026-12-14T12:00:00.000Z',
    data: {
      fixedExpenses: [
        {
          id: 'f1',
          name: 'Aluguel',
          amount: 1500,
          dueDay: 10,
          category: 'aluguel',
          paymentMethod: 'boleto',
          active: true,
          startMonth: '2026-01',
          endMonth: null,
          notes: '',
        },
      ],
      variableExpenses: [
        {
          id: 'v1',
          name: 'Mercado',
          amount: 80,
          date: '2026-12-14',
          monthKey: '2026-12',
          category: 'outro',
          paymentMethod: 'pix',
          paid: true,
          notes: '',
        },
      ],
      installments: [],
      revenues: [{ id: 'r1', name: 'Salário', baseAmount: 5000, startMonth: '2026-01' }],
      monthOverrides: [
        { id: 'o1', type: 'cardBillAmount', itemId: 'card_1', monthKey: '2026-12', amount: 300 },
      ],
      settings: { theme: 'default', cardBills: [{ id: 'card_1', name: 'Inter', dueDay: 10 }] },
      meta: {},
      ...overrides,
    },
  };
}

const invalidOverride = backup({
  monthOverrides: [
    { id: 'o1', type: 'cardBillAmount', itemId: 'card_1', monthKey: '2026-12', amount: 300 },
    { id: 'o2', type: 'algoQueNaoExiste', itemId: 'card_1', monthKey: '2026-12', paid: true },
  ],
});

describe('validateBackup', () => {
  it('aceita um backup válido e devolve o estado', () => {
    const result = validateBackup(backup());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.fixedExpenses).toHaveLength(1);
      expect(result.state.monthOverrides).toHaveLength(1);
    }
  });

  it('rejeita override com type inválido', () => {
    const result = validateBackup(invalidOverride);
    expect(result).toEqual({ ok: false, errors: ['monthOverrides[1].type: tipo desconhecido'] });
  });

  it.each([
    ['id vazio', { fixedExpenses: [{ id: '', amount: 1 }] }, 'fixedExpenses[0].id'],
    [
      'número não finito',
      { variableExpenses: [{ id: 'v', amount: 'abc' }] },
      'variableExpenses[0].amount',
    ],
    [
      'monthKey inválido',
      { monthOverrides: [{ id: 'o', type: 'revenue', itemId: 'r', monthKey: '2026-1' }] },
      'monthOverrides[0].monthKey',
    ],
    [
      'date inválida',
      { variableExpenses: [{ id: 'v', amount: 1, date: '14/12/2026' }] },
      'variableExpenses[0].date',
    ],
    [
      'dueDay fora de 1..31',
      { fixedExpenses: [{ id: 'f', amount: 1, dueDay: 32 }] },
      'fixedExpenses[0].dueDay',
    ],
    [
      'closingDay fora de 1..31',
      { settings: { cardBills: [{ id: 'c', name: 'C', closingDay: 0 }] } },
      'cardBills[0].closingDay',
    ],
    ['tabela que não é lista', { revenues: {} as unknown as unknown[] }, 'revenues'],
  ])('rejeita %s', (_label, overrides, expectedPath) => {
    const result = validateBackup(backup(overrides as Partial<ExportData['data']>));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join('\n')).toContain(expectedPath);
  });

  it('rejeita o arquivo inteiro (nenhum estado parcial)', async () => {
    const file = new File([JSON.stringify(invalidOverride)], 'backup.json');
    await expect(importFinanceBackupFile(file)).rejects.toBeInstanceOf(BackupValidationError);
  });
});

describe('import por link com backup inválido', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('não escreve nada no repositório e limpa o hash', async () => {
    const repository = { replaceAll: vi.fn(async () => {}), clearAll: vi.fn(async () => {}) };
    const queue = { cancel: vi.fn(), run: <R>(op: () => Promise<R>) => op() };
    const setState = vi.fn();
    const actions = createActions(setState, { repository, queue });
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    window.history.replaceState(null, '', `/#import=${encodeStateToHash(invalidOverride)}`);
    renderHook(() => useHashImport({ isReady: true, onImport: actions.importFinanceState }));

    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('nada foi importado'));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(repository.replaceAll).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
  });

  it('com backup válido, grava pelo repositório antes de trocar o estado', async () => {
    const calls: string[] = [];
    const repository = {
      replaceAll: vi.fn(async () => {
        calls.push('replaceAll');
      }),
      clearAll: vi.fn(async () => {}),
    };
    const queue = { cancel: vi.fn(), run: <R>(op: () => Promise<R>) => op() };
    const setState = vi.fn((_next: SetStateAction<FinanceState | null>) => {
      calls.push('setState');
    });
    const actions = createActions(setState, { repository, queue });
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    window.history.replaceState(null, '', `/#import=${encodeStateToHash(backup())}`);
    renderHook(() => useHashImport({ isReady: true, onImport: actions.importFinanceState }));

    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(calls).toEqual(['replaceAll', 'setState']);
  });

  it('espera a hidratação (isReady) antes de processar o link', () => {
    const onImport = vi.fn(async () => {});
    window.history.replaceState(null, '', `/#import=${encodeStateToHash(backup())}`);

    renderHook(() => useHashImport({ isReady: false, onImport }));

    expect(window.location.hash).not.toBe('');
    expect(onImport).not.toHaveBeenCalled();
  });
});
