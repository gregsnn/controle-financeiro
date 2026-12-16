import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { setupApp } from './helpers';

const dist = mkdtempSync(join(tmpdir(), 'cf-dist-'));
mkdirSync(join(dist, 'assets'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');
writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log(1)');
writeFileSync(join(dist, 'icon.svg'), '<svg/>');

const { request } = setupApp({ staticDir: dist });

describe('servidor entrega o app (STATIC_DIR)', () => {
  it('a página do app vem sem cache; arquivos com hash, com cache de um ano', async () => {
    const page = await request('/');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<title>app</title>');
    expect(page.headers.get('cache-control')).toBe('no-cache');
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");

    const asset = await request('/assets/index-abc123.js');
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toContain('immutable');

    const icon = await request('/icon.svg');
    expect(icon.headers.get('cache-control')).toBe('no-cache');
  });

  it('qualquer outro caminho abre o app; /api continua com erro JSON', async () => {
    const deep = await request('/lancamentos');
    expect(deep.status).toBe(200);
    expect(await deep.text()).toContain('<title>app</title>');

    const api = await request('/api/v1/nao-existe');
    expect(api.status).toBe(404);
    expect(((await api.json()) as { error: { code: string } }).error.code).toBe('not_found');
  });

  it('não sai da pasta do app', async () => {
    const res = await request('/../../etc/passwd');
    expect(await res.text()).not.toContain('root:');
  });
});
