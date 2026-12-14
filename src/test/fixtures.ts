import type {
  Card,
  FixedExpense,
  Installment,
  Revenue,
  VariableExpense,
} from '../shared/domain/types';

/** Dados de exemplo de dezembro de 2026 (hoje = 14/12), parecidos com o protótipo. */
export const TODAY = () => new Date(2026, 11, 14, 12);

export const revenue = (over: Partial<Revenue> = {}): Revenue => ({
  id: 'rev_salario',
  name: 'Salário',
  baseAmount: 7500,
  active: true,
  startMonth: '2026-01',
  endMonth: null,
  paymentDay: 5,
  recurring: true,
  notes: '',
  ...over,
});

export const fixed = (over: Partial<FixedExpense> = {}): FixedExpense => ({
  id: 'fix_aluguel',
  name: 'Aluguel',
  amount: 1650,
  dueDay: 5,
  category: 'aluguel',
  paymentMethod: 'boleto',
  card: null,
  active: true,
  startMonth: '2026-01',
  endMonth: null,
  notes: '',
  ...over,
});

export const installment = (over: Partial<Installment> = {}): Installment => ({
  id: 'inst_notebook',
  name: 'Notebook',
  totalInstallments: 10,
  currentInstallment: 1,
  installmentValue: 350,
  card: 'card_nu',
  category: 'outro',
  startMonth: '2026-10',
  active: true,
  closedAt: null,
  ...over,
});

export const variable = (over: Partial<VariableExpense> = {}): VariableExpense => ({
  id: 'var_uber',
  name: 'Uber',
  amount: 27.9,
  date: '2026-12-14',
  monthKey: '2026-12',
  category: 'outro',
  paymentMethod: 'cartao',
  card: 'card_nu',
  paid: false,
  notes: '',
  ...over,
});

export const card = (over: Partial<Card> = {}): Card => ({
  id: 'card_nu',
  name: 'Nubank',
  closingDay: 20,
  dueDay: 27,
  ...over,
});
