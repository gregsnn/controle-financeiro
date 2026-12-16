import type { FinanceIdPrefix } from '../domain/types';

/** 80 bits aleatórios (criptográficos) em base 36: não colidem entre aparelhos. */
function randomPart(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('');
}

/** `prefixo_<ms de criação em base 36>_<aleatório>`. */
export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomPart()}`;
}

export function createFinanceId(prefix: FinanceIdPrefix): string {
  return createId(prefix);
}

/** Quando o id foi criado (`prefixo_<base36 ms>_…`), ou `null` para ids de outro formato. */
export function idCreatedAt(id: string): Date | null {
  const match = /^[a-z]+_([0-9a-z]{6,})_[0-9a-z]+$/.exec(id);
  if (!match) return null;
  const ms = parseInt(match[1], 36);
  // Entre 2020 e 2100: fora disso, não é um carimbo de criação.
  return ms > 1577836800000 && ms < 4102444800000 ? new Date(ms) : null;
}
