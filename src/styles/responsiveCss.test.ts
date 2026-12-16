import { describe, expect, it } from 'vitest';

/**
 * Etapa 6 (celular, teclado e leitor de tela): regras de layout que o jsdom não calcula.
 * Os testes leem o CSS do disco (no Vitest, `?raw` de .css volta vazio) e conferem que a
 * regra que resolve cada achado continua lá.
 */
interface NodeFs {
  readFileSync: (path: string, encoding: 'utf8') => string;
  readdirSync: (path: string, options: { recursive: true }) => string[];
}
// Sem @types/node no projeto: o nome do módulo vai numa variável e o tipo é declarado aqui.
const FS_MODULE = 'node:fs';
const fs = (await import(/* @vite-ignore */ FS_MODULE)) as NodeFs;

const css: Record<string, string> = Object.fromEntries(
  fs
    .readdirSync('src', { recursive: true })
    .filter((path) => path.endsWith('.css'))
    .map((path) => [`/src/${path.replace(/\\/g, '/')}`, fs.readFileSync(`src/${path}`, 'utf8')])
);

const file = (path: string) => {
  const source = css[path];
  if (source === undefined) throw new Error(`CSS não encontrado: ${path}`);
  return source;
};

/** Corpo do primeiro bloco `{ … }` que começa no seletor/at-rule dado (com chaves aninhadas). */
function block(source: string, head: string): string {
  const start = source.indexOf(head);
  if (start < 0) return '';
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth === 0) return source.slice(open + 1, index);
  }
  return '';
}

describe('Etapa 6 · layout e tipografia', () => {
  it('TELAS-27: a tipografia é em rem (segue o tamanho de fonte do navegador)', () => {
    const tokens = file('/src/styles/theme/tokens.css');
    const sizes = [...tokens.matchAll(/--t-\d+:\s*([^;]+);/g)].map((match) => match[1].trim());
    expect(sizes.length).toBeGreaterThanOrEqual(7);
    sizes.forEach((size) => expect(size).toMatch(/rem$/));
    const literalPx = Object.entries(css).flatMap(([path, source]) =>
      source
        .split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => /font-size:\s*\d+(\.\d+)?px/.test(line))
        .map(({ index }) => `${path}:${index + 1}`)
    );
    expect(literalPx).toEqual([]);
  });

  it('TELAS-13: o menu lateral fica à esquerda em qualquer largura; só o conteúdo tem largura máxima', () => {
    const shell = block(file('/src/app/components/Shell.css'), '.shell.is-desktop {');
    expect(shell).not.toMatch(/max-width/);
    expect(shell).not.toMatch(/margin:\s*0 auto/);
    expect(file('/src/features/today/components/TodayScreen.css')).toMatch(
      /\.today-cols\.is-wide\s*\{[^}]*repeat|\.today-cols\.is-wide\s*\{[^}]*minmax\(0, 1\.15fr\) minmax\(0, 1fr\) minmax\(0, 1fr\)/
    );
  });

  it('TELAS-14: em "Precisa de atenção" o valor desce para baixo do nome quando o bloco é estreito (1024 px)', () => {
    const today = file('/src/features/today/components/TodayScreen.css');
    expect(block(today, '.attention {')).toMatch(/container:\s*attention\s*\/\s*inline-size/);
    const narrow = block(today, '@container attention');
    expect(narrow).toMatch(/\.row-main > \.val/);
    expect(narrow).toMatch(/display:\s*none/);
    expect(narrow).toMatch(/\.attn-amt/);
  });

  it('TELAS-15: no celular estreito, linhas de Contas do mês em dois andares e cabeçalho numa linha', () => {
    const board = file('/src/shared/ui/crud/commitmentBoard.css');
    expect(block(board, '.cgroup {')).toMatch(/container:\s*cgroup\s*\/\s*inline-size/);
    const narrow = block(board, '@container cgroup');
    expect(narrow).toMatch(/flex-wrap:\s*wrap/);
    expect(narrow).toMatch(/\.tag\s*\{[^}]*white-space:\s*normal/);
    const shell = file('/src/app/components/Shell.css');
    expect(block(shell, '.appbar {')).toMatch(/flex-wrap:\s*nowrap/);
    expect(shell).toMatch(/\.appbar \.month-short\s*\{[^}]*display:\s*inline/);
  });

  it('TELAS-16: celular deitado tem cabeçalho que rola e barra de baixo numa linha só', () => {
    const shell = file('/src/app/components/Shell.css');
    const landscape = block(shell, '@media (max-height: 480px) and (orientation: landscape)');
    expect(block(landscape, '.appbar {')).toMatch(/position:\s*static/);
    expect(block(landscape, '.dock {')).toMatch(/display:\s*flex/);
    expect(landscape).toMatch(/--dock-h:\s*56px/);
  });
});
