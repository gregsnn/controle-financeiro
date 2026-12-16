# Persistência

Toda leitura e escrita de dados passa pelo contrato `FinanceRepository`
(`financeRepository.ts`). Nenhum componente fala com o banco: a UI usa o store
(`src/shared/state`), e o store usa o repositório. O ESLint proíbe importar `dexie`
fora de `dexie/**`.

```
financeRepository.ts          contrato (EntityRepository por entidade + settings/meta)
financeRepository.contract.ts suíte de testes que toda implementação deve passar
schema.ts                     emptyFinanceData() e versão do formato
dexie/db.ts                   banco IndexedDB (versão 7)
dexie/dexieFinanceRepository  implementação local (padrão do app)
memory/                       implementação em memória (testes e referência)
backup/                       export e import v3 (validação antes de gravar)
```

## Regras do contrato

- Ids estáveis em string; toda entidade tem `updatedAt` (ISO) e `deletedAt` (ISO ou `null`).
- Exclusão é lógica: `delete(id, at)` grava `deletedAt`. `list()` devolve só os vivos;
  `list({ includeDeleted: true })` devolve tudo; `list({ since })` só o que mudou depois.
- Sem regra de negócio no repositório: quem chama (o store) carimba `updatedAt`/`deletedAt`.
  Encerrar fixa/receita (`endMonth`) e parcela (`closedAt`) é regra de domínio e fica no store.
- `replaceAll` (import) e `clearAll` (reset) são atômicos.

## Migração v7

A versão 7 é a única declarada. Ao abrir um banco v6, troca nomes de cartão pelo id
(`domain/legacyCleanup.ts`), apaga a tabela `backups` e tira do `settings` o que não é
mais usado. A mesma limpeza roda ao importar um backup. Sai quando os dados forem para o
servidor.

## Como plugar um backend (RestFinanceRepository)

1. Criar `rest/restFinanceRepository.ts` implementando `FinanceRepository`:
   - `list({ since })` → `GET /entities?since=<iso>&includeDeleted=<bool>`
   - `put` / `putMany` → `PUT /entities/:id` (ou `PUT /entities` em lote), corpo com
     `updatedAt`; o servidor resolve conflito por `updatedAt` (última escrita vence).
   - `delete(id, at)` → `DELETE /entities/:id` lógico (o servidor grava `deletedAt`).
   - `observe(cb)` → polling de `list({ since })` ou SSE.
   - `settings`/`meta` → `GET/PUT /settings`, `GET/PUT /meta`.
   - `replaceAll`/`clearAll` → endpoints de importação/limpeza da conta.
2. Rodar `runFinanceRepositoryContract('REST', ...)` contra um servidor de teste.
3. Trocar a implementação em `getDefaultFinanceStore` (`src/shared/state/StoreProvider.tsx`).
   Para offline-first, manter o Dexie como cache local e sincronizar com `list({ since })`.
