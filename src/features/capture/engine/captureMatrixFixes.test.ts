import { describe, expect, it } from 'vitest';
import { parseAmount } from './amountParser';
import { captureMatrixContext } from './captureFixtures';
import { matchCard } from './cardMatcher';
import { classifyCategory } from './categoryClassifier';
import { parseCaptureDate } from './dateParser';
import { parseInstallment } from './installmentParser';
import { parseCaptureInput } from './parser';

const today = '2026-12-14';
const { cards, categories } = captureMatrixContext;

describe('amountParser (matrix fixes)', () => {
  it('reads "k" and "mil" suffixes', () => {
    expect(parseAmount('tv 1k 5x c6')?.amount).toBe(1000);
    expect(parseAmount('mercado 2,5k')?.amount).toBe(2500);
    expect(parseAmount('curso 2 mil nubank')?.amount).toBe(2000);
  });

  it('reads thousands separated by dot without cents', () => {
    expect(parseAmount('1.500 conserto notebook pix')?.amount).toBe(1500);
    expect(parseAmount('escola 1.250 mensal dia 7')?.amount).toBe(1250);
    expect(parseAmount('mercado 1.234,56')?.amount).toBe(1234.56);
  });

  it('does not treat words next to the number as a product model', () => {
    expect(parseAmount('aluguel 1800 fixo dia 5')?.amount).toBe(1800);
    expect(parseAmount('uber 28 ontem')?.amount).toBe(28);
    expect(parseAmount('luz 180 paga')?.amount).toBe(180);
    expect(parseAmount('mercado 15 reais')?.amount).toBe(15);
    expect(parseAmount('almoço 38 vr')?.amount).toBe(38);
    expect(parseAmount('R$ 25 cafe')?.amount).toBe(25);
  });

  it('ignores dd/mm/aaaa as a value', () => {
    expect(parseAmount('03/12/2026 padaria 18,30')?.amount).toBe(18.3);
  });
});

describe('dateParser (matrix fixes)', () => {
  const options = { today };

  it('resolves hoje, ontem and anteontem from context.today', () => {
    expect(parseCaptureDate('uber 28 hoje', '2026-12', options)).toEqual({
      day: 14,
      date: '2026-12-14',
    });
    expect(parseCaptureDate('uber 28 ontem', '2026-12', options)?.date).toBe('2026-12-13');
    expect(parseCaptureDate('uber 28 anteontem', '2026-12', options)?.date).toBe('2026-12-12');
    expect(parseCaptureDate('uber ontem', '2026-12', { today: '2026-03-01' })?.date).toBe(
      '2026-02-28'
    );
    expect(parseCaptureDate('uber ontem', '2026-12', { today: '2026-01-01' })?.date).toBe(
      '2025-12-31'
    );
  });

  it('reads dd/mm and dd/mm/aaaa', () => {
    expect(parseCaptureDate('dentista 180 10/12', '2026-12', options)?.date).toBe('2026-12-10');
    expect(parseCaptureDate('sorvete 14 pix 08/12', '2026-12', options)?.date).toBe('2026-12-08');
    expect(parseCaptureDate('padaria 03/12/2026', '2026-12', options)?.date).toBe('2026-12-03');
    expect(parseCaptureDate('padaria 03/11/25', '2026-12', options)?.date).toBe('2025-11-03');
    expect(parseCaptureDate('padaria 31/02', '2026-12', options)).toEqual({
      invalid: true,
      text: '31/02',
    });
  });

  it('keeps "2/10" with a card as an installment, not a date', () => {
    expect(
      parseCaptureDate('geladeira 240 2/10 itau', '2026-12', { today, hasCard: true })
    ).toBeNull();
    expect(parseInstallment('geladeira 240 2/10 itau', { hasCard: true })).toMatchObject({
      currentInstallment: 2,
      totalInstallments: 10,
    });
  });

  it('accepts "vencimento N"', () => {
    expect(parseCaptureDate('fatura itau vencimento 10', '2026-12', options)).toEqual({
      day: 10,
      date: '2026-12-10',
    });
  });
});

describe('installmentParser (matrix fixes)', () => {
  it('does not read dd/mm dates as installments', () => {
    expect(parseInstallment('dentista 180 10/12', { hasCard: false })).toBeNull();
    expect(parseInstallment('fatura inter vence 08/12', { hasCard: true })).toBeNull();
    expect(parseInstallment('recebi 1500 dia 10/12')).toBeNull();
  });

  it('keeps explicit parcel words as installments', () => {
    expect(parseInstallment('parcela 3/12 sofa')).toMatchObject({ totalInstallments: 12 });
  });

  it('reads total with thousands separator before "em Nx"', () => {
    expect(parseInstallment('passagem 1.200 em 4x nubank')).toMatchObject({
      totalInstallments: 4,
      amount: 1200,
      amountRole: 'totalAmount',
    });
    expect(parseInstallment('curso 4x de 1.250,50')).toMatchObject({ amount: 1250.5 });
  });
});

describe('cardMatcher (matrix fixes)', () => {
  it('matches nicknames and accents', () => {
    expect(matchCard('uber 19,9 nu', cards)?.id).toBe('nubank');
    expect(matchCard('fatura do nu 760', cards)?.id).toBe('nubank');
    expect(matchCard('remedio 38,40 itaú', cards)?.id).toBe('itau');
    expect(matchCard('Uber 33,20 C6', cards)?.id).toBe('c6');
  });

  it('ignores punctuation around the card name', () => {
    expect(matchCard('mercado 230, nubank.', cards)?.id).toBe('nubank');
  });

  it('does not match a nickname inside another word', () => {
    expect(matchCard('nutella 20', cards)).toBeNull();
  });
});

describe('categoryClassifier (matrix fixes)', () => {
  it('classifies common daily words', () => {
    expect(classifyCategory('uber 32 pix', categories)).toBe('transporte');
    expect(classifyCategory('ifood 45,90', categories)).toBe('alimentacao');
    expect(classifyCategory('farmacia 47', categories)).toBe('saude');
    expect(classifyCategory('racao 89,90 pet', categories)).toBe('pet');
    expect(classifyCategory('cinema 60', categories)).toBe('lazer');
    expect(classifyCategory('livro 54', categories)).toBe('educacao');
  });

  it('matches short words only as whole words', () => {
    expect(classifyCategory('barbeiro 45', categories)).toBe('outro');
    expect(classifyCategory('bar 85', categories)).toBe('lazer');
  });

  it('only returns categories that exist in the context', () => {
    expect(classifyCategory('uber 32', { outro: 'OUTRO' })).toBe('outro');
  });
});

describe('intent confidence (matrix fixes)', () => {
  it('never marks a wrong or ambiguous capture as high confidence', () => {
    const noCard = parseCaptureInput('fatura 760', captureMatrixContext).draft;
    expect(noCard.intent).toBe('cardBill');
    expect(noCard.confidence).toBe('low');
    expect(noCard.missingFields).toContain('card');
    expect(noCard.alternatives).toContain('variableExpense');
  });

  it('parses hoje and ontem using context.today', () => {
    expect(parseCaptureInput('uber 28 ontem', captureMatrixContext).draft.fields).toMatchObject({
      amount: 28,
      date: '2026-12-13',
    });
  });
});
