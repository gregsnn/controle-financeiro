import { describe, expect, it } from 'vitest';
import { installmentStartMonthFrom } from './executor';
import type { CaptureDraft } from './types';

const draft = (day: number): CaptureDraft => ({
  id: 'd',
  rawText: '',
  intent: 'installment',
  confidence: 'high',
  warnings: [],
  fields: { date: `2026-12-${String(day).padStart(2, '0')}`, day, card: 'nu' },
  missingFields: [],
  alternatives: [],
});

const context = {
  currentMonthKey: '2026-12',
  cards: [{ id: 'nu', name: 'Nubank', closingDay: 20, dueDay: 27 }],
};

describe('installmentStartMonthFrom', () => {
  it('compra no dia do fechamento ainda entra no ciclo atual', () => {
    expect(installmentStartMonthFrom(draft(20), context)).toBe('2026-12');
  });

  it('compra depois do fechamento vai para a fatura seguinte', () => {
    expect(installmentStartMonthFrom(draft(21), context)).toBe('2027-01');
  });
});
