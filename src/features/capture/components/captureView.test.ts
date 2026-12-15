import { describe, expect, it } from 'vitest';
import { captureMatrixContext } from '../engine/captureFixtures';
import { parseCaptureInput } from '../engine/parser';
import { buildParsedRows, savedText, withCleanDescription, withDefaultDate } from './captureView';

const parse = (text: string) =>
  withDefaultDate(
    withCleanDescription(parseCaptureInput(text, captureMatrixContext).draft),
    captureMatrixContext
  );

describe('captureView', () => {
  it('tira o valor da descrição e data o gasto de hoje quando a frase não tem data', () => {
    const draft = parse('mercado 230 nubank');
    expect(draft.fields).toMatchObject({ description: 'mercado', date: '2026-12-14', day: 14 });
  });

  it('não mexe em descrição que só tem números diferentes do valor', () => {
    const draft = withCleanDescription({
      ...parseCaptureInput('mercado 230', captureMatrixContext).draft,
      fields: { description: 'ps5 slim', amount: 230 },
    });
    expect(draft.fields.description).toBe('ps5 slim');
  });

  it('respeita a data escrita e não data fixas; com outro mês aberto usa hoje (DADOS-08)', () => {
    expect(parse('mercado 50 ontem').fields.date).toBe('2026-12-13');
    const fixedDraft = {
      ...parseCaptureInput('aluguel 1650', captureMatrixContext).draft,
      intent: 'fixedExpense' as const,
      fields: { description: 'aluguel', amount: 1650, day: 5 },
    };
    expect(withDefaultDate(fixedDraft, captureMatrixContext)).toBe(fixedDraft);
    const otherMonth = withDefaultDate(
      parseCaptureInput('mercado 50', captureMatrixContext).draft,
      {
        ...captureMatrixContext,
        currentMonthKey: '2027-01',
      }
    );
    expect(otherMonth.fields.date).toBe('2026-12-14');
    expect(otherMonth.fields.dateDefault).toBe(true);
  });

  // Nubank vence dia 12 e não tem fechamento: o motor infere o dia 6, então a compra
  // do dia 14 entra na fatura de janeiro (mesma regra do executor).
  it('marca parcela e categoria deduzida como "Confira" e monta o texto de salvo', () => {
    const draft = parse('mercado 230 nubank 3x');
    const rows = buildParsedRows(draft, captureMatrixContext);
    const doubts = rows.filter((row) => row.doubt).map((row) => row.key);
    expect(doubts).toEqual(['installments', 'category']);
    expect(rows.find((row) => row.key === 'installments')?.reason).toBe('A 1ª entra em janeiro');
    expect(savedText(draft, captureMatrixContext, '')).toMatch(
      /^Mercado, R\$\s230,00 em 3x no Nubank$/
    );
  });

  it('campo obrigatório ausente diz qual falta ("Falta o cartão")', () => {
    const draft = {
      ...parse('tv 1200'),
      intent: 'installment' as const,
      fields: { description: 'tv', amount: 1200, totalInstallments: 3 },
      missingFields: ['card'],
    };
    const missing = buildParsedRows(draft, captureMatrixContext).filter(
      (row) => row.value === 'Falta o cartão'
    );
    expect(missing.length).toBeGreaterThan(0);
    expect(missing.every((row) => row.doubt)).toBe(true);
  });

  it('texto de salvo sem descrição usa "Gasto" e um único valor, sem "r$" minúsculo', () => {
    const draft = parse('230');
    const text = savedText(
      {
        ...draft,
        intent: 'variableExpense',
        fields: { ...draft.fields, amount: 230, description: '' },
      },
      captureMatrixContext,
      'Despesa variável - R$ 230,00'
    );
    expect(text).toMatch(/^Gasto, R\$\s230,00$/);
    expect(text).not.toMatch(/r\$/);
  });
});
