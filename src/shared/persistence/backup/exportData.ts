import { migrateLegacySettings, normalizeCards } from '../../domain/migrations';
import {
  normalizeFixedExpense,
  normalizeInstallment,
  normalizeRevenue,
  normalizeVariableExpense,
  readSettingsExtras,
} from '../../domain/normalizers';
import type { FinanceData, MonthOverride } from '../../domain/types';
import { nowISO, toLocalDate, toMonthKey } from '../../lib/dates';
import { emptyFinanceData, financeSchemaVersion } from '../schema';

/** Formato atual do backup. A v2 (cartões em `settings.cardBills`) continua aceita. */
export const EXPORT_VERSION = 3;

export interface ExportData {
  version: number;
  exportedAt: string;
  data: {
    fixedExpenses: unknown[];
    variableExpenses: unknown[];
    installments: unknown[];
    revenues: unknown[];
    monthOverrides: unknown[];
    cards?: unknown[];
    settings: Record<string, unknown>;
    meta: Record<string, unknown>;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function toDate(value: unknown, fallback: Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

function toNullableDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  return toDate(value, new Date(NaN));
}

const records = (list: unknown[]) => list.filter(isRecord);

/**
 * Monta os dados a partir de um backup v2 ou v3 (já validado por `validateBackup`).
 * v2: cartões em `settings.cardBills` e tema `default|premium`; v3: tabela `cards`.
 */
export function buildFinanceDataFromBackup(input: unknown): FinanceData {
  const root = isRecord(input) && isRecord(input.data) ? input.data : toRecord(input);
  const settings = toRecord(root.settings);
  const meta = toRecord(root.meta);
  const base = emptyFinanceData();

  const targetMonth =
    typeof settings.currentMonthKey === 'string' && /^\d{4}-\d{2}$/.test(settings.currentMonthKey)
      ? settings.currentMonthKey
      : toMonthKey();
  const legacy = migrateLegacySettings(
    settings,
    records(toArray(root.monthOverrides)) as unknown as MonthOverride[],
    targetMonth
  );

  return {
    fixedExpenses: records(toArray(root.fixedExpenses)).map(normalizeFixedExpense),
    variableExpenses: records(toArray(root.variableExpenses)).map(normalizeVariableExpense),
    installments: records(toArray(root.installments)).map(normalizeInstallment),
    revenues: records(toArray(root.revenues)).map(normalizeRevenue),
    monthOverrides: legacy.monthOverrides,
    cards: Array.isArray(root.cards) ? normalizeCards(root.cards) : legacy.cards,
    settings: { theme: legacy.theme, ...readSettingsExtras(settings) },
    meta: {
      schemaVersion: financeSchemaVersion,
      createdAt: toDate(meta.createdAt, base.meta.createdAt),
      lastResetAt: toNullableDate(meta.lastResetAt),
    },
  };
}

/** Monta o backup v3 a partir dos dados em memória (função pura). */
export function buildExportData(data: FinanceData, exportedAt: string = nowISO()): ExportData {
  return {
    version: EXPORT_VERSION,
    exportedAt,
    data: {
      fixedExpenses: data.fixedExpenses,
      variableExpenses: data.variableExpenses,
      installments: data.installments,
      revenues: data.revenues,
      monthOverrides: data.monthOverrides,
      cards: data.cards,
      settings: { ...data.settings },
      meta: { ...data.meta },
    },
  };
}

/** Grava o pendente antes de exportar (vem do store: `actions.flush`). */
type Flush = () => Promise<void>;

export function encodeStateToHash(state: ExportData): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeHashToState(hash: string): unknown {
  try {
    const padded =
      hash.replace(/-/g, '+').replace(/_/g, '/') + '=='.slice(0, (4 - (hash.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as unknown;
  } catch (e) {
    console.error('Erro ao decodificar hash:', e);
    return null;
  }
}

/** Gera o link de importação a partir dos dados em memória, depois de gravar o pendente. */
export async function generateExportLink(data: FinanceData, flush: Flush): Promise<string> {
  await flush();
  const encoded = encodeStateToHash(buildExportData(data));
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}#import=${encoded}`;
}

/**
 * Baixa o backup JSON do estado em memória, depois de gravar o pendente. Devolve o nome do
 * arquivo, para o aviso de confirmação (USO-22).
 */
export async function downloadJSON(data: FinanceData, flush: Flush): Promise<string> {
  await flush();
  const backup = buildExportData(data);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const fileName = `controle-financeiro-backup-${toLocalDate()}.json`;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}
