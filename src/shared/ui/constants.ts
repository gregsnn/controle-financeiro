import { DEFAULT_CARD_ID } from '../domain/constants';
import { sentenceCase } from '../lib/format/labels';

export const CATEGORIES: Record<string, string> = {
  casa: 'CASA',
  telefone: 'TELEFONE',
  aluguel: 'ALUGUEL',
  streaming: 'STREAMING',
  seguro: 'SEGURO',
  investimento: 'INVESTIMENTO',
  outro: 'OUTRO',
};

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * Garante que o valor atual apareça no select mesmo fora da lista conhecida
 * (ex.: categoria "Pet" ou meio "VR" vindos de um backup), sem trocá-lo por um default.
 */
export function withCurrentOption(options: SelectOption[], current: string): SelectOption[] {
  if (!current || options.some((option) => option.value === current)) return options;
  return [{ value: current, label: current }, ...options];
}

export function categoryOptions(current: string): SelectOption[] {
  return withCurrentOption(
    Object.entries(CATEGORIES).map(([value, label]) => ({ value, label: sentenceCase(label) })),
    current
  );
}

/** Categorias do dia a dia para gastos variáveis (as de fixas não cobrem mercado, transporte...). */
export const VARIABLE_CATEGORIES: Record<string, string> = {
  mercado: 'Mercado',
  alimentacao: 'Alimentação',
  transporte: 'Transporte',
  saude: 'Saúde',
  lazer: 'Lazer',
  compras: 'Compras',
  casa: 'Casa',
  outro: 'Outro',
};

export function variableCategoryOptions(current: string): SelectOption[] {
  return withCurrentOption(
    Object.entries(VARIABLE_CATEGORIES).map(([value, label]) => ({ value, label })),
    current
  );
}

export interface BillCardConfig {
  key: string;
  label: string;
  color?: string;
}

export const BILL_CARDS: BillCardConfig[] = [];

export const BILL_CARD_KEYS: string[] = [];

export const CARD_ORDER = [DEFAULT_CARD_ID] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  debito: 'DÉBITO',
  credito: 'CRÉDITO',
  casa: 'CASA',
  telefone: 'TELEFONE',
  aluguel: 'ALUGUEL',
  cartao: 'CARTÃO',
  streaming: 'STREAMING',
  seguro: 'SEGURO',
  investimento: 'INVESTIMENTO',
  mercado: 'MERCADO',
  alimentacao: 'ALIMENTAÇÃO',
  transporte: 'TRANSPORTE',
  saude: 'SAÚDE',
  lazer: 'LAZER',
  compras: 'COMPRAS',
  outro: 'OUTRO',
};

export const CARD_LABELS: Record<string, string> = {
  [DEFAULT_CARD_ID]: 'OUTROS',
};

export const CARD_NAMES: Record<string, string> = {
  [DEFAULT_CARD_ID]: 'Outro',
};
