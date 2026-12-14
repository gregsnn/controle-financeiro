#!/usr/bin/env node
// Mede o carregamento inicial do build: chunk de entrada + todos os imports estáticos
// (modulepreload) que o dist/index.html referencia. Falha se o gzip passar do limite.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = Number(process.env.BUNDLE_LIMIT_KB ?? 180);
const distDir = resolve(process.argv[2] ?? 'dist');
const htmlPath = join(distDir, 'index.html');

if (!existsSync(htmlPath)) {
  console.error(`check-bundle: ${htmlPath} não existe. Rode "npm run build" antes.`);
  process.exit(1);
}

const html = readFileSync(htmlPath, 'utf8');
const tagPattern = /<(script|link)\b[^>]*>/g;
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1];

const files = new Set();
for (const [tag, kind] of html.matchAll(tagPattern)) {
  const isEntry = kind === 'script' && attr(tag, 'type') === 'module' && attr(tag, 'src');
  const isPreload = kind === 'link' && attr(tag, 'rel') === 'modulepreload' && attr(tag, 'href');
  if (!isEntry && !isPreload) continue;
  const url = isEntry ? attr(tag, 'src') : attr(tag, 'href');
  if (/^https?:\/\//.test(url)) continue;
  // Remove o `base` (ex.: /controle-financeiro/) e fica com o caminho dentro de dist.
  const assetIndex = url.indexOf('assets/');
  files.add(assetIndex >= 0 ? url.slice(assetIndex) : url.replace(/^\/+/, ''));
}

if (files.size === 0) {
  console.error('check-bundle: nenhum chunk de entrada encontrado em dist/index.html.');
  process.exit(1);
}

let totalBytes = 0;
for (const file of [...files].sort()) {
  const gzipBytes = gzipSync(readFileSync(join(distDir, file)), { level: 9 }).length;
  totalBytes += gzipBytes;
  console.log(`  ${file.padEnd(48)} ${(gzipBytes / 1024).toFixed(2).padStart(8)} kB gzip`);
}

const totalKb = totalBytes / 1024;
console.log(`check-bundle: inicial ${totalKb.toFixed(2)} kB gzip (limite ${LIMIT_KB} kB)`);
if (totalKb >= LIMIT_KB) {
  console.error('check-bundle: carregamento inicial acima do limite.');
  process.exit(1);
}
