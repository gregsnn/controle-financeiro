/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

/**
 * Cores literais só em `styles/theme/tokens.css`. Exceção documentada: as cores das
 * marcas dos bancos em `shared/lib/bankColors.ts` (identidade dos cartões).
 * Testes ficam de fora (fixtures podem ter cor de cartão salva).
 */
const ALLOWED = new Set(['/src/styles/theme/tokens.css', '/src/shared/lib/bankColors.ts']);

const files = import.meta.glob(['/src/**/*.{css,ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const HEX = /#[0-9a-fA-F]{3,8}\b/;
const RGB = /\brgba?\(/;
const HSL = /\bhsla?\(/;

function offenders(): string[] {
  return Object.entries(files)
    .filter(([path]) => !ALLOWED.has(path))
    .flatMap(([path, source]) =>
      source
        .split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => HEX.test(line) || RGB.test(line) || HSL.test(line))
        .map(({ line, index }) => `${path}:${index + 1}: ${line.trim()}`)
    );
}

describe('cores só nos tokens', () => {
  it('varre os arquivos do app', () => {
    expect(Object.keys(files).length).toBeGreaterThan(50);
    expect(Object.keys(files)).toContain('/src/styles/base.css');
  });

  it('não há hex, rgb() ou hsl() fora de tokens.css (e das cores de bancos)', () => {
    expect(offenders()).toEqual([]);
  });
});
