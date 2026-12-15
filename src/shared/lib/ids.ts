import type { FinanceIdPrefix } from '../domain/types';

export function createFinanceId(prefix: FinanceIdPrefix): string {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

/** Quando o id foi criado (`prefixo_<base36 ms>_…`), ou `null` para ids de outro formato. */
export function idCreatedAt(id: string): Date | null {
  const match = /^[a-z]+_([0-9a-z]{6,})_[0-9a-z]+$/.exec(id);
  if (!match) return null;
  const ms = parseInt(match[1], 36);
  // Entre 2020 e 2100: fora disso, não é um carimbo de criação.
  return ms > 1577836800000 && ms < 4102444800000 ? new Date(ms) : null;
}
