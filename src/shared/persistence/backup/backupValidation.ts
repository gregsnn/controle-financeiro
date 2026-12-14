import { OVERRIDE_TYPES } from '../../domain/constants';
import type { FinanceData } from '../../domain/types';
import { buildFinanceDataFromBackup } from './exportData';

export type BackupValidationResult =
  | { ok: true; data: FinanceData }
  | { ok: false; errors: string[] };

export class BackupValidationError extends Error {
  constructor(readonly errors: string[]) {
    super(`Backup inválido:\n${errors.join('\n')}`);
    this.name = 'BackupValidationError';
  }
}

type UnknownRecord = Record<string, unknown>;

const MONTH_KEY = /^\d{4}-\d{2}$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const OVERRIDE_TYPE_VALUES = new Set<string>(Object.values(OVERRIDE_TYPES));

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isMissing = (value: unknown) => value === undefined || value === null || value === '';

/** Coleta erros de um registro com mensagens no formato `tabela[i].campo: problema`. */
class RecordChecker {
  constructor(
    private readonly record: UnknownRecord,
    private readonly path: string,
    private readonly errors: string[]
  ) {}

  private fail(field: string, problem: string) {
    this.errors.push(`${this.path}.${field}: ${problem}`);
  }

  id(field = 'id') {
    const value = this.record[field];
    if (typeof value !== 'string' || value.trim() === '') this.fail(field, 'texto não vazio');
    return this;
  }

  finite(field: string, { optional = false } = {}) {
    const value = this.record[field];
    if (optional && isMissing(value)) return this;
    if (typeof value !== 'number' || !Number.isFinite(value)) this.fail(field, 'número finito');
    return this;
  }

  pattern(field: string, regex: RegExp, label: string, { optional = false } = {}) {
    const value = this.record[field];
    if (optional && isMissing(value)) return this;
    if (typeof value !== 'string' || !regex.test(value)) this.fail(field, label);
    return this;
  }

  monthKey(field: string, options: { optional?: boolean } = {}) {
    return this.pattern(field, MONTH_KEY, 'mês no formato AAAA-MM', options);
  }

  day(field: string) {
    const value = this.record[field];
    if (isMissing(value)) return this;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 31) {
      this.fail(field, 'dia entre 1 e 31');
    }
    return this;
  }

  boolean(field: string) {
    const value = this.record[field];
    if (!isMissing(value) && typeof value !== 'boolean') this.fail(field, 'verdadeiro ou falso');
    return this;
  }

  oneOf(field: string, allowed: Set<string>) {
    const value = this.record[field];
    if (typeof value !== 'string' || !allowed.has(value)) this.fail(field, 'tipo desconhecido');
    return this;
  }
}

function checkTable(
  root: UnknownRecord,
  table: string,
  errors: string[],
  check: (checker: RecordChecker, record: UnknownRecord) => void
) {
  const value = root[table];
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    errors.push(`${table}: deve ser uma lista`);
    return;
  }
  value.forEach((item, index) => {
    const path = `${table}[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${path}: deve ser um objeto`);
      return;
    }
    check(new RecordChecker(item, path, errors), item);
  });
}

/**
 * Valida um backup (arquivo JSON ou link) antes de qualquer escrita.
 * Qualquer erro rejeita o arquivo inteiro: não existe import parcial.
 */
export function validateBackup(input: unknown): BackupValidationResult {
  if (!isRecord(input)) return { ok: false, errors: ['backup: deve ser um objeto JSON'] };

  const root = isRecord(input.data) ? input.data : input;
  const errors: string[] = [];

  checkTable(root, 'fixedExpenses', errors, (c) =>
    c
      .id()
      .finite('amount')
      .day('dueDay')
      .monthKey('startMonth', { optional: true })
      .monthKey('endMonth', { optional: true })
  );

  checkTable(root, 'variableExpenses', errors, (c) =>
    c
      .id()
      .finite('amount')
      .pattern('date', DATE_KEY, 'data no formato AAAA-MM-DD', { optional: true })
      .monthKey('monthKey', { optional: true })
      .boolean('paid')
  );

  checkTable(root, 'installments', errors, (c) =>
    c
      .id()
      .finite('installmentValue')
      .finite('totalInstallments', { optional: true })
      .finite('currentInstallment', { optional: true })
      .monthKey('startMonth', { optional: true })
      .monthKey('closedAt', { optional: true })
  );

  checkTable(root, 'revenues', errors, (c, record) => {
    // Backups antigos usam `amount` no lugar de `baseAmount`.
    c.id().finite(record.baseAmount === undefined ? 'amount' : 'baseAmount');
    c.day('paymentDay').monthKey('startMonth', { optional: true });
    c.monthKey('endMonth', { optional: true });
  });

  checkTable(root, 'monthOverrides', errors, (c) =>
    c
      .id()
      .oneOf('type', OVERRIDE_TYPE_VALUES)
      .id('itemId')
      .monthKey('monthKey')
      .finite('amount', { optional: true })
      .boolean('paid')
      .boolean('hidden')
  );

  checkTable(root, 'cards', errors, (c) => c.id().id('name').day('dueDay').day('closingDay'));

  const settings = root.settings;
  if (settings !== undefined && !isRecord(settings)) {
    errors.push('settings: deve ser um objeto');
  } else if (settings && Array.isArray(settings.cardBills)) {
    checkTable(settings, 'cardBills', errors, (c) =>
      c.id().id('name').day('dueDay').day('closingDay')
    );
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: buildFinanceDataFromBackup(input) };
}

/** Lê e valida um arquivo de backup; lança `BackupValidationError` se for inválido. */
export async function importFinanceBackupFile(file: File): Promise<FinanceData> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new BackupValidationError(['arquivo: JSON inválido']);
  }
  const result = validateBackup(raw);
  if (!result.ok) throw new BackupValidationError(result.errors);
  return result.data;
}
