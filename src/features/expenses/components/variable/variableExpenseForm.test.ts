import { describe, expect, it } from 'vitest';
import type { VariableExpense } from '../../../../shared/domain/types';
import { buildVariableExpensePayload, variableExpenseToForm } from './variableExpenseForm';

const item: VariableExpense = {
  id: 'var_1',
  name: 'Mercado',
  amount: 87.5,
  date: '2026-12-10',
  monthKey: '2026-12',
  category: 'mercado',
  paymentMethod: 'pix',
  card: null,
  paid: true,
  notes: 'Cupom: arroz, feijão, café',
};

describe('variableExpenseForm', () => {
  it('editar preserva as notas (ex.: itens lidos do cupom)', () => {
    const form = { ...variableExpenseToForm(item), name: 'Mercado do mês' };
    const payload = buildVariableExpensePayload(form, '2026-12');
    expect(payload).toMatchObject({ name: 'Mercado do mês', notes: 'Cupom: arroz, feijão, café' });
  });
});
