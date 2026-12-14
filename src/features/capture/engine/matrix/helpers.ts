import type { CaptureExample, CaptureExpected, CaptureIntent } from '../types';

interface ExampleOptions {
  expected?: CaptureExpected;
  requiresReview?: boolean;
  tags?: string[];
}

/** Atalho para escrever linhas da matriz de forma compacta. */
export function example(
  input: string,
  expectedIntent: CaptureIntent,
  description: string,
  options: ExampleOptions = {}
): CaptureExample {
  return { input, expectedIntent, description, ...options };
}
