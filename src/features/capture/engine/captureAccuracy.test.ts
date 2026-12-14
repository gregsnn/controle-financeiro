import { describe, expect, it } from 'vitest';
import { captureMatrixContext } from './captureFixtures';
import { CAPTURE_EXAMPLES } from './exampleMatrix';
import { HOLDOUT_EXAMPLES } from './matrix/holdout';
import { parseCaptureInput } from './parser';
import type { CaptureExample, CaptureExpected } from './types';

export const ACCURACY_TARGETS = {
  intent: 0.95,
  amount: 0.98,
  explicitDate: 1,
  card: 0.92,
  category: 0.85,
  installments: 0.95,
};

// Pisos medidos para as metas ainda não atingidas (só podem subir).
export const ACCURACY_FLOOR: Partial<typeof ACCURACY_TARGETS> = {};

type Metric = keyof typeof ACCURACY_TARGETS;

interface Failure {
  input: string;
  metric: Metric | 'confidence';
  expected: unknown;
  actual: unknown;
}

interface Report {
  rates: Record<Metric, number>;
  counts: Record<Metric, number>;
  failures: Failure[];
}

const FIELD_BY_METRIC: Record<Exclude<Metric, 'intent'>, [keyof CaptureExpected, string]> = {
  amount: ['amount', 'amount'],
  explicitDate: ['date', 'date'],
  card: ['card', 'card'],
  category: ['category', 'category'],
  installments: ['totalInstallments', 'totalInstallments'],
};

function evaluate(examples: CaptureExample[]): Report {
  const hits: Record<Metric, number> = {
    intent: 0,
    amount: 0,
    explicitDate: 0,
    card: 0,
    category: 0,
    installments: 0,
  };
  const counts = { ...hits };
  const failures: Failure[] = [];

  for (const example of examples) {
    const { draft } = parseCaptureInput(example.input, captureMatrixContext);

    counts.intent += 1;
    if (draft.intent === example.expectedIntent) hits.intent += 1;
    else {
      failures.push({
        input: example.input,
        metric: 'intent',
        expected: example.expectedIntent,
        actual: draft.intent,
      });
      if (draft.confidence === 'high') {
        failures.push({
          input: example.input,
          metric: 'confidence',
          expected: 'not high',
          actual: draft.confidence,
        });
      }
    }
    if (example.requiresReview && draft.confidence === 'high') {
      failures.push({
        input: example.input,
        metric: 'confidence',
        expected: 'requiresReview not high',
        actual: draft.confidence,
      });
    }

    for (const [metric, [expectedKey, fieldKey]] of Object.entries(FIELD_BY_METRIC) as [
      Exclude<Metric, 'intent'>,
      [keyof CaptureExpected, string],
    ][]) {
      const expectedValue = example.expected?.[expectedKey];
      if (expectedValue === undefined) continue;
      counts[metric] += 1;
      const actual = draft.fields[fieldKey];
      const ok =
        typeof expectedValue === 'number'
          ? typeof actual === 'number' && Math.abs(actual - expectedValue) < 0.005
          : actual === expectedValue;
      if (ok) hits[metric] += 1;
      else failures.push({ input: example.input, metric, expected: expectedValue, actual });
    }
  }

  const rates = Object.fromEntries(
    (Object.keys(hits) as Metric[]).map((metric) => [
      metric,
      counts[metric] ? hits[metric] / counts[metric] : 1,
    ])
  ) as Record<Metric, number>;
  return { rates, counts, failures };
}

function printReport(title: string, report: Report) {
  console.table(
    (Object.keys(report.rates) as Metric[]).map((metric) => ({
      metric,
      n: report.counts[metric],
      accuracy: `${(report.rates[metric] * 100).toFixed(1)}%`,
      target: `${ACCURACY_TARGETS[metric] * 100}%`,
    }))
  );
  if (report.failures.length) {
    console.log(`${title}: ${report.failures.length} falhas`);
    console.table(report.failures);
  }
}

function expectReport(report: Report, enforceFloor: boolean) {
  (Object.keys(ACCURACY_TARGETS) as Metric[]).forEach((metric) => {
    const target = enforceFloor
      ? (ACCURACY_FLOOR[metric] ?? ACCURACY_TARGETS[metric])
      : ACCURACY_TARGETS[metric];
    // Intenção e valor têm que cumprir a meta cheia.
    const required = metric === 'intent' || metric === 'amount' ? ACCURACY_TARGETS[metric] : target;
    expect(report.rates[metric], metric).toBeGreaterThanOrEqual(required);
  });
}

describe('capture accuracy matrix', () => {
  const matrix = evaluate(CAPTURE_EXAMPLES);

  it('has the expected size and coverage', () => {
    expect(CAPTURE_EXAMPLES.length).toBeGreaterThanOrEqual(155);
    expect(
      CAPTURE_EXAMPLES.filter((example) => example.expected?.date).length
    ).toBeGreaterThanOrEqual(20);
    expect(new Set(CAPTURE_EXAMPLES.map((example) => example.input)).size).toBe(
      CAPTURE_EXAMPLES.length
    );
  });

  it('meets accuracy targets (or measured floors)', () => {
    printReport('matriz', matrix);
    expectReport(matrix, true);
  });

  it('never reports high confidence on a wrong intent or on review-required inputs', () => {
    expect(matrix.failures.filter((failure) => failure.metric === 'confidence')).toEqual([]);
  });
});

describe('capture accuracy holdout (written after the fixes)', () => {
  const holdout = evaluate(HOLDOUT_EXAMPLES);

  it('has about 20 phrases', () => {
    expect(HOLDOUT_EXAMPLES.length).toBeGreaterThanOrEqual(20);
  });

  it('reports accuracy without overfitting to the matrix', () => {
    printReport('holdout', holdout);
    expect(holdout.rates.intent).toBeGreaterThanOrEqual(0.8);
    expect(holdout.rates.amount).toBeGreaterThanOrEqual(0.9);
  });
});
