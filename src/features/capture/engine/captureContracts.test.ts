import { describe, expect, it } from 'vitest';
import { CAPTURE_EXAMPLES } from './exampleMatrix';
import { createCaptureDraft, parseCaptureInput } from './parser';
import type { CaptureIntent } from './types';
import { captureMatrixContext, captureTestContext } from './captureFixtures';

const supportedIntents: CaptureIntent[] = [
  'variableExpense',
  'fixedExpense',
  'installment',
  'revenue',
  'cardBill',
  'markAsPaid',
  'unknown',
];

describe('capture contracts', () => {
  it('keeps the global example matrix explicit and complete', () => {
    expect(CAPTURE_EXAMPLES.length).toBeGreaterThanOrEqual(155);
    expect(new Set(CAPTURE_EXAMPLES.map((example) => example.expectedIntent))).toEqual(
      new Set(supportedIntents)
    );
  });

  it('creates a low-confidence draft without side effects', () => {
    const draft = createCaptureDraft(' mercado 123,45 ');

    expect(draft.id).toMatch(/^capture_/);
    expect(draft.rawText).toBe('mercado 123,45');
    expect(draft.intent).toBe('unknown');
    expect(draft.confidence).toBe('low');
    expect(draft.fields).toEqual({});
    expect(draft.missingFields).toEqual([]);
  });

  it('marks empty input as non executable and missing raw text', () => {
    const result = parseCaptureInput('   ', captureTestContext);

    expect(result.executable).toBe(false);
    expect(result.destinationLabel).toBe('Revisar lançamento');
    expect(result.draft.missingFields).toEqual(['rawText']);
    expect(result.draft.warnings).toContain('Informe uma descrição para capturar.');
  });

  it('parses every matrix example into the base CaptureResult contract', () => {
    CAPTURE_EXAMPLES.forEach((example) => {
      const { draft, executable, destinationLabel } = parseCaptureInput(
        example.input,
        captureMatrixContext
      );

      expect(executable).toBe(false);
      expect(destinationLabel).toBe('Revisar lançamento');
      expect(draft.rawText).toBe(example.input);
      expect(supportedIntents).toContain(draft.intent);
      expect(['high', 'medium', 'low']).toContain(draft.confidence);
      expect(draft.id).toMatch(/^capture_/);
      expect(Array.isArray(draft.warnings)).toBe(true);
      expect(Array.isArray(draft.missingFields)).toBe(true);
      expect(Array.isArray(draft.alternatives)).toBe(true);
      if (example.requiresReview) {
        expect(draft.confidence, example.input).not.toBe('high');
      }
      if (draft.intent !== example.expectedIntent) {
        expect(draft.confidence, example.input).not.toBe('high');
      }
    });
  });

  it('keeps the legacy test context working without context.today', () => {
    const result = parseCaptureInput('uber 32 pix', captureTestContext);
    expect(result.draft.intent).toBe('variableExpense');
    expect(result.draft.fields.amount).toBe(32);
  });
});
