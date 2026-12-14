import { afterEach, describe, expect, it, vi } from 'vitest';
import { addMonths, daysInMonth, monthDiff, parseMonthKey, toLocalDate, toMonthKey } from './dates';

describe('dates', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('usa o dia local às 23h30 BRT (02h30 UTC do dia seguinte)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T02:30:00Z'));
    expect(toLocalDate()).toBe('2026-12-14');
    expect(toMonthKey()).toBe('2026-12');
  });

  it('vira o ano corretamente', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T02:30:00Z'));
    expect(toLocalDate()).toBe('2026-12-31');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-05', -17)).toBe('2024-12');
    expect(monthDiff('2026-11', '2027-02')).toBe(3);
    expect(monthDiff('2027-02', '2026-11')).toBe(-3);
  });

  it('parseMonthKey cria a data local do primeiro dia', () => {
    const date = parseMonthKey('2026-12');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(1);
    expect(toMonthKey(date)).toBe('2026-12');
  });

  it('trata fevereiro bissexto', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2026-12')).toBe(31);
    expect(toLocalDate(new Date(2024, 1, 29, 23, 59))).toBe('2024-02-29');
  });
});

describe('changeMonth', () => {
  it('não pula fevereiro quando o dia atual é 31', async () => {
    const { changeMonth } = await import('../domain/stateReducers');
    const { emptyFinanceState } = await import('./persistence/schema');
    const state = { ...emptyFinanceState(), currentDate: new Date(2026, 0, 31) };
    expect(toMonthKey(changeMonth(state, 1).currentDate)).toBe('2026-02');
    expect(toMonthKey(changeMonth(state, -1).currentDate)).toBe('2025-12');
  });
});
