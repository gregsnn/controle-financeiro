import { createFinanceId } from '../lib/ids';
import { OVERRIDE_TYPES } from './constants';
import type { Card, MonthOverride, Theme } from './types';

export function parseLegacyCardBill(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value;
  }

  const raw = String(value).trim();
  if (!raw) return null;
  let normalized = raw.replace(/\s/g, '').replace(/[R$]/g, '');
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

/** Normaliza a lista de cartões (antes em `settings.cardBills`), preservando a ordem. */
export function normalizeCards(value: unknown): Card[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((card, index) => {
    if (!card || typeof card !== 'object') return [];
    const record = card as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    if (!id || !name) return [];

    const normalized: Card = { id, name };
    if (typeof record.color === 'string' && record.color.trim()) {
      normalized.color = record.color.trim();
    }
    if (typeof record.dueDay === 'number' && Number.isFinite(record.dueDay)) {
      normalized.dueDay = record.dueDay;
    }
    if (typeof record.closingDay === 'number' && Number.isFinite(record.closingDay)) {
      normalized.closingDay = record.closingDay;
    }
    if (typeof record.createdOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(record.createdOn)) {
      normalized.createdOn = record.createdOn;
    }
    normalized.order =
      typeof record.order === 'number' && Number.isFinite(record.order) ? record.order : index;
    if (typeof record.updatedAt === 'string') normalized.updatedAt = record.updatedAt;
    return [normalized];
  });
}

/** Tema antigo: `'premium'` era o escuro; qualquer outro valor vira claro. */
export function migrateTheme(value: unknown): Theme {
  return value === 'premium' || value === 'dark' ? 'dark' : 'light';
}

/**
 * Faturas no formato muito antigo (`settings.cardBills` como objeto `{ cartão: valor }`)
 * viram overrides `cardBillAmount` do mês informado, salvo se o mês já tiver algum.
 */
export function legacyCardBillOverrides(
  rawCardBills: unknown,
  existingOverrides: MonthOverride[],
  targetMonthKey: string
): MonthOverride[] {
  if (!rawCardBills || typeof rawCardBills !== 'object' || Array.isArray(rawCardBills)) return [];
  const alreadyHasBill = existingOverrides.some(
    (override) =>
      override.type === OVERRIDE_TYPES.CARD_BILL_AMOUNT && override.monthKey === targetMonthKey
  );
  if (alreadyHasBill) return [];

  return Object.entries(rawCardBills as Record<string, unknown>).flatMap(([card, value]) => {
    if (card.trim() === '') return [];
    const amount = parseLegacyCardBill(value);
    if (amount === null) return [];
    return [
      {
        id: createFinanceId('ovr'),
        type: OVERRIDE_TYPES.CARD_BILL_AMOUNT,
        itemId: card,
        monthKey: targetMonthKey,
        amount,
      },
    ];
  });
}

export interface LegacySettingsResult {
  theme: Theme;
  cards: Card[];
  monthOverrides: MonthOverride[];
}

/**
 * Converte `settings` do formato v5/backup v2 (tema `default|premium`, cartões dentro de
 * `settings.cardBills`) para o formato atual: tema `light|dark` e cartões como entidades.
 */
export function migrateLegacySettings(
  settings: Record<string, unknown>,
  monthOverrides: MonthOverride[],
  targetMonthKey: string
): LegacySettingsResult {
  return {
    theme: migrateTheme(settings.theme),
    cards: normalizeCards(settings.cardBills),
    monthOverrides: [
      ...monthOverrides,
      ...legacyCardBillOverrides(settings.cardBills, monthOverrides, targetMonthKey),
    ],
  };
}
