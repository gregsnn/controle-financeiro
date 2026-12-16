# Controle Financeiro

App pessoal de controle financeiro mensal: mostra quanto ainda dá para gastar no mês,
com fixas, parcelas, receitas, faturas de cartão e o "Anotar gasto" (texto livre, foto de
cupom, PDF ou XML de nota fiscal).

## Tecnologias

React 18 · TypeScript estrito · Vite 8 · Dexie (IndexedDB) · Chart.js (sob demanda) ·
Tesseract.js e pdfjs (leitura de cupons) · Vitest + Testing Library · ESLint + Prettier.

## Comandos

```bash
npm ci               # instala as dependências
npm run dev          # servidor de desenvolvimento
npm test             # testes (Vitest)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm run build        # build de produção
npm run check:bundle # falha se o carregamento inicial passar de 180 kB gzip
npm run format       # Prettier
```

O pre-commit (Husky) roda typecheck, lint e testes. O CI roda tudo isso, mais build,
tamanho do bundle e `npm audit`, e só publica se passar.

## Servidor (API + Postgres)

Fica em `server/` (Node 22, Hono, Postgres via `postgres`, migrações em `server/migrations`).

```bash
cp .env.example .env     # ajuste DATABASE_URL e TEST_DATABASE_URL
npm run server:dev       # sobe a API em http://localhost:8787 e aplica as migrações
npm run dev              # o app (porta 3000) repassa /api para a API
npm run test:server      # testes da API contra o Postgres de TEST_DATABASE_URL
```

Para usar o app com login localmente, ponha `VITE_BACKEND=api` no `.env`. Em produção, o
`Dockerfile` gera uma imagem só (app + API) e `deploy/` sobe tudo numa VM com HTTPS e backup
diário: veja [deploy/README.md](deploy/README.md).

## Onde está cada coisa

Ver [ARCHITECTURE.md](ARCHITECTURE.md).
