# Blueprint de implementação (3b, 3c, 3d, 3e)

Fontes: docs/spec-reestruturacao.md (aprovada), docs/design/proposta-regua.md e docs/design/prototipo-regua.html. Regra: um commit por etapa (subcommits opcionais), cada um com `npm run typecheck && npm run lint && npm test && npm run build` passando. O pre-commit do husky roda lint e test.

## Padrões atuais (base)
- Estado: `useState` único em `src/shared/state/FinanceContext.tsx`; ações recriadas a cada mudança (`useMemo([state])`, linhas 99-106); cadeia `actionFactory.ts` → `stateReducers.ts`. Três defaults vazios: `schema.ts:34`, `migrations.ts:24`, `FinanceContext.tsx:109`.
- Persistência: `storage.ts` (Dexie, DB `controle-financeiro-v2-db`, versões 1, 3, 5). `saveState` regrava as 7 tabelas; `reset()` faz `db.delete()`. Save debounced em `financeContextInternals.ts:83-139`, `beforeunload` registrado a cada mudança.
- `useHashImport.ts`: `setTimeout(100)`, chama `onImport` antes da hidratação terminar e faz `location.reload()` após 500 ms (corrida).
- `exportData.ts:120,161`: export lê do disco; linha 206 tem globais em `window`.
- `normalizers.ts:14-18,94-99`: meios desconhecidos viram `boleto`/`pix`.
- `summarySelectors.ts:262-265`: `cardKeys` já contém `billKeys`; `.concat(billKeys)` duplica, e chaves legadas por nome ("inter") não resolvem para o id → card "Fatura Inter" duplicado.
- `buildMonth.ts:53-54`: `new Date('YYYY-MM-01')` em UTC.
- `softDeleteItem` (`utils.ts:52`) é o encerramento de fixas/receitas por `endMonth`/`closedAt` (semântica de domínio, não exclusão).

---

## 3b. Fase 0: bugs de dados, tipos e CI

### Criar
- `src/shared/lib/dates.ts` (fonte única de datas): `toLocalDate(d=new Date())` → `YYYY-MM-DD` local; `toMonthKey`; `parseMonthKey(k)` → `new Date(y, m-1, 1)`; `addMonths`; `monthDiff` (aritmética pura); `daysInMonth`; `nowISO()` só para timestamps (updatedAt), nunca para dia/mês.
- `src/shared/lib/dates.test.ts`: `vi.setSystemTime(new Date('2026-12-15T02:30:00Z'))` (23h30 BRT de 14/12) → `toLocalDate()` = `'2026-12-14'`; virada de ano; fevereiro bissexto.
- `src/shared/state/persistQueue.ts`: fila serial — `schedule(state)` (debounce 250 ms), `cancel()`, `flush(): Promise<void>`, `run<T>(op)` (serializa após escritas em curso).
- `src/shared/lib/persistence/backupValidation.ts`: `validateBackup(input: unknown): { ok: true; state } | { ok: false; errors: string[] }`. Validadores à mão: `id` string não vazia, números finitos, `monthKey` `/^\d{4}-\d{2}$/`, `date` `/^\d{4}-\d{2}-\d{2}$/`, `type` de override em `OVERRIDE_TYPES`, `dueDay`/`closingDay` 1..31. Qualquer erro rejeita o arquivo inteiro.
- `.github/workflows/ci.yml` (substitui `deploy.yml`): `on: push` e `pull_request`. Job `verify`: Node 22, `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm audit --audit-level=critical`. Jobs `build-pages` e `deploy`: `needs: verify`, `if: github.event_name == 'push' && github.ref == 'refs/heads/master'`; permissões de pages no nível do job.

### Modificar
- Datas: trocar `toISOString` em `factories.ts:41-42`, `normalizers.ts:79-80`, `utils.ts:57`, `VariableExpensesSection.tsx:58-60`, `exportData.ts:186`. `buildMonth.ts:48-59` usa `monthDiff`; `new Date(`${key}-01T00:00:00`)` → `parseMonthKey`. `utils.monthKey` reexporta `toMonthKey`.
- `schema.ts`: `emptyFinanceState()` é a única definição; remover `createEmptyFinanceState` e o `defaultState` do contexto.
- `storage.ts`/`financeRepository.ts`: `replaceAll(state)` (transação rw: clear + bulkPut) e `clearAll()`. `reset()` usa `clearAll()`.
- `financeContextInternals.ts`: usar `persistQueue`; `lastPersistedRef` para pular save redundante; listeners `visibilitychange` (hidden) e `pagehide` num efeito com deps `[]` chamando `queue.flush()`.
- `actionFactory.ts`: `importFinanceState` async: `queue.cancel()` → `await queue.run(() => repo.replaceAll(next))` → marcar persistido → `setState(next)`. `resetDatabase`: `queue.cancel()` → `await queue.run(repo.clearAll)` → `setState({...emptyFinanceState(), meta:{..., lastResetAt: new Date()}})`. Nunca `null`; remover `resetDatabaseState`.
- `useHashImport.ts`: recebe `isReady`; sem `setTimeout` nem reload. `validateBackup` → confirmação → `await onImport` → limpar hash com `history.replaceState`.
- `exportData.ts`: `buildExportData(state)` pura; `downloadJSON(state)`/`generateExportLink(state)` fazem `await flush()` antes. Remover globais `window`. `ExportButton` lê o estado via hook.
- `stateReducers.ts`: `upsertMonthOverride` grava só campos do tipo:
  `OVERRIDE_FIELDS = { fixedExpense:['amount','name','hidden'], revenue:['amount','name','hidden'], fixedExpensePayment:['paid'], revenuePayment:['paid'], installmentPayment:['paid'], cardBillPayment:['paid'], revenueAmount:['amount'], cardBillAmount:['amount'] }`. `MonthOverride` ganha `name?` e `hidden?` (já usados por `applyOverride`). `softDeleteItem<T extends object>(item, date, field: keyof T)` resolve os 6 erros de tsc.
- `normalizers.ts`: preservar `paymentMethod`/`category` desconhecidos; default só para ausente/vazio. Selects mostram o valor atual mesmo fora da lista. Teste round-trip "Pet" e "VR".
- `summarySelectors.ts:262-278`: resolver cada chave para o id do cartão (id ou nome normalizado em `cardList`) e deduplicar com `Set`. Teste: cartão `{id:'card_1', name:'Inter'}` + override `itemId:'inter'` → 1 card só.
- `FinanceApp.tsx`: remover `as any` (196, 200, 227) tipando props. Botões do header: ícone lucide + `aria-label` sempre; texto escondido no mobile por CSS (ícone nunca some). Revisar `layout/responsive.css` (`color: transparent` em :66 e :474).
- `types.ts`: `FixedExpense.recurring?: boolean`.
- `tsconfig.json`: `include: ["src","vite.config.ts","vitest.config.ts","vitest.setup.ts"]`, `noImplicitAny: true`, remover `composite`, `types: ["vitest/globals","@testing-library/jest-dom"]`.
- `vitest.setup.ts`: `import '@testing-library/jest-dom/vitest'` (resolve os 114 TS2339).
- `vitest.config.ts`: `process.env.TZ = 'America/Sao_Paulo'` no topo.
- `package.json`: `@types/react`/`@types/react-dom` `^18.3`; script `typecheck: tsc --noEmit`; devDependency `fake-indexeddb`; lockfile regenerado sem `--legacy-peer-deps`.
- `.husky/pre-commit`: adicionar `npm run typecheck`.

### Testes novos
- `storage.test.ts` (fake-indexeddb): após `replaceAll`, 100% no IDB; save agendado antes do import não sobrescreve.
- `exportData.test.ts`: edição de 100 ms antes aparece no export.
- `actions.test.ts`: após reset, `addVariableExpense` funciona, estado não é null.
- `backupValidation.test.ts`: override com `type` inválido rejeita e não escreve (spy no repo).
- `normalizers.test.ts`: round-trip "Pet"/"VR".

### Pronto quando
`tsc --noEmit` com 0 erros; CI verde em PR e deploy só após verify; `npm ci` sem flag; aceites P0 da Fase 0 com teste. Proibido `@ts-ignore`; `as unknown as` só em fronteira de I/O. Ordem: setup jest-dom → stateReducers → resto.

---

## 3c. Fase 1: arquitetura (comportamento do usuário não muda)

### Estrutura alvo
```
src/app/                 App.tsx, main.tsx (shell, providers, navegação)
src/features/<x>/        components/ hooks/ selectors/ i18n/
src/shared/domain/       types, constants (PAYMENT_METHODS, cardLabelMap), factories, normalizers, reducers/
src/shared/persistence/  financeRepository.ts, dexie/{db.ts,dexieFinanceRepository.ts}, backup/{exportData,backupValidation}.ts, README.md
src/shared/state/        financeStore.ts, writeQueue.ts, hooks.ts, StoreProvider.tsx
src/shared/ui/           crud/, modals/, inputs/
src/shared/lib/          dates, ids, memo, format/, i18n/
```
`shared/lib/persistence` vai para `shared/persistence`. Regra eslint `no-restricted-imports`: `dexie` só em `src/shared/persistence/dexie/**`.

### Contrato do repositório
```ts
export interface SyncMeta { id: string; updatedAt: string; deletedAt: string | null }
export interface EntityRepository<T extends SyncMeta> {
  list(opts?: { includeDeleted?: boolean; since?: string }): Promise<T[]>;
  put(item: T): Promise<void>;
  putMany(items: T[]): Promise<void>;
  delete(id: string, at?: string): Promise<void>; // lógico: grava deletedAt
  observe(cb: (items: T[]) => void): () => void;  // liveQuery; num cliente REST vira polling/SSE
}
export interface FinanceRepository {
  fixedExpenses; variableExpenses; installments; revenues; monthOverrides; cards: EntityRepository<...>;
  settings: { get(): Promise<Settings>; put(s: Settings): Promise<void> };
  meta: { get(): Promise<Meta>; put(m: Meta): Promise<void> };
  replaceAll(snapshot): Promise<void>; clearAll(): Promise<void>;
}
```
Sem regra de negócio no repositório. Ids string. `Card = CardBillItem & SyncMeta`. README descreve como plugar `RestFinanceRepository` (`GET /entities?since=`, `PUT /entities/:id`, `DELETE` lógico).

### Migração Dexie v6 (sem perda; nome do banco igual; versões 1/3/5 mantidas)
```ts
this.version(6).stores({
  fixedExpenses: 'id,active,startMonth,endMonth,updatedAt',
  variableExpenses: 'id,monthKey,date,paymentMethod,card,paid,updatedAt',
  installments: 'id,active,startMonth,closedAt,updatedAt',
  revenues: 'id,active,startMonth,endMonth,updatedAt',
  monthOverrides: 'id,type,itemId,monthKey,updatedAt',
  cards: 'id,updatedAt', settings: 'key', meta: 'key', backups: 'id',
}).upgrade(async (tx) => {
  // 1) snapshot de todas as tabelas em backups['pre-v6'] na mesma transação
  // 2) updatedAt ??= now; deletedAt ??= null em todas as entidades
  // 3) settings.cardBills → tabela cards (e apaga a chave)
  // 4) theme 'premium' → 'dark', senão 'light'
});
```
Erro no upgrade aborta e o banco fica em v5. Teste `dexie/db.migration.test.ts` com fake-indexeddb: banco v5 com dados reais (cartão legado, override, tema premium) → abre v6 → confere contagem, soma de `amount` por tabela, cartões e `backups['pre-v6']`.
Exclusão: `removeVariableExpense` grava `deletedAt`; remover fixa/receita continua sendo encerramento por `endMonth`; `removeInstallment` grava `deletedAt` nos overrides removidos. Store mantém só registros vivos. Export v3 com `cards` e meta; import aceita v2 e v3 via `validateBackup`.

### Store
```ts
export interface StoreState { status: 'loading'|'ready'|'error'; data: FinanceData; viewMonth: MonthKey }
export interface FinanceStore { getState(): StoreState; subscribe(l: () => void): () => void; actions: FinanceActions }
export function createFinanceStore(repo: FinanceRepository, opts?: { now?: () => Date }): FinanceStore;
```
- `actions` criado uma vez (estável). Ação: reducer puro na fatia → `set()` → `writeQueue.put(entity, item)`. Ações genéricas add/update/remove + `changeMonth`, `setTheme`, `upsertMonthOverride`, `clearMonthOverride`, `importBackup`, `reset`, `hydrate`.
- `writeQueue.ts`: coalesce `Map<entity:id, item>`, flush 250 ms; `installLifecycleFlush()` registrado uma vez (flag de módulo p/ HMR/StrictMode) em `visibilitychange` hidden e `pagehide`. Import/reset usam `cancel()`+`run()`.
- `hooks.ts`: `useFinanceSelector(sel)` via `useSyncExternalStore`; `useFinanceActions()`. Seletores derivados memoizados por `memoizeByRefs` (`shared/lib/memo.ts`).
- `viewMonth` não persiste: abre sempre no mês corrente.
- Remover `FinanceContext.tsx`, `financeContextInternals.ts`, `actionFactory.ts`, `actions.ts`, `useFinanceActions.ts`, `useFinanceData.ts` antigos. `stateReducers.ts` → `shared/domain/reducers/*.ts` puros por entidade.
- `src/test/renderWithStore.tsx` com `InMemoryFinanceRepository` (também referência do contrato).

### CRUD unificado (`src/shared/ui/crud/`)
`useEntityCrud<T>(entity, { validate, toForm, fromForm })` + `EntityList`, `EntityFormModal`, `ConfirmDelete`, `RowActions` (44 px). Consolidar `shared/crud/*`. Dividir `VariableExpensesSection` (534) e `CardBillsSection` (592) em componentes ≤ ~200 linhas. `PAYMENT_METHODS` e `cardLabelMap` em `shared/domain/constants.ts`.

### Código morto e outros
- Remover `features/cards/MonthNav.tsx` + teste, `app/components/ImportButton.tsx`, `shared/hooks/useDebounce.ts`, `overlayscrollbars(-react)`.
- Tema `'light'|'dark'` em `[data-theme='dark']`. `month-nav.css` dividido.
- i18n: `shared/lib/i18n/createT.ts` (`createT({ 'pt-BR': dict })` → `t(key, params)` tipado); cada feature com `i18n/pt-BR.ts` (`as const`). Formatadores `Intl` memoizados em `shared/lib/format`. Remover en-US e `I18nProvider`.
- Ícone: `src/img/greg_icon.png` (1,4 MB) → `public/icon.svg` + `public/icon-192.png` ≤ 50 kB. Atualizar `index.html`.
- Bundle: chunks automáticos do Vite 8 no lugar de `manualChunks`; Chart.js só via `chartLoader`; pdf.js/tesseract via `import()`. `scripts/check-bundle.mjs` (gzip do chunk de entrada < 180 kB) no CI.

### Testes
Render: atualizar uma despesa não re-renderiza aba inativa (`Profiler`). `writeQueue`: só o item alterado chega a `put`; flush em `visibilitychange`. Suíte de contrato para InMemory e Dexie. Migração v6. Testes atuais migrados para `renderWithStore`.

### Riscos
Migração v6 roda no aparelho do Greg (recomendar export manual antes do deploy; snapshot pre-v6 cobre). Ações antes de `ready` entram em fila. Subdividir: 3c-1 (repo, v6, store), 3c-2 (CRUD e pastas), 3c-3 (código morto, i18n, ícone, bundle).

---

## 3d. Fase 3: margem, fatura projetada e Régua (depende de 3c)

### `src/features/today/selectors/monthMargin.ts`
```ts
export const MARGIN_THRESHOLDS = { paceOk: 1.0, paceWarn: 1.2, lowSlackRatio: 0.1, lowSlackMinDays: 3, expectedFloorDays: 3 } as const;
export type MarginStatus = 'ok'|'warn'|'over'|'neutral';
export interface MonthMargin {
  tense: 'past'|'current'|'future'; status: MarginStatus; reason: 'normal'|'noRevenue'|'negativeBase';
  R; Rrec; toReceive; F; P; L; V; S: number; D: number; d; dr; Q; E; r; perDayPlan: number|null;
}
export function selectMonthMargin(i: { monthView: MonthView; monthKey: MonthKey; today: string }): MonthMargin;
```
Centavos inteiros internamente. `F` = fixas visíveis com override (pagas ou não); `P` = `monthView.installments`; `V` = variáveis com `monthKey = M`; `cardBillAmount` nunca entra. Ordem: R=0 → neutral; L≤0 → over/negativeBase sem ritmo; passado → cor pelo sinal de S; futuro → neutral, Q=L/D; corrente: S<0 || r>1,2 → over; r>1 || (S<0,1L && dr>3) → warn; senão ok. Testes por caso: sem receita, L≤0, ok, warn por ritmo, warn por folga, over por S<0, over por ritmo, dias 1 e 2 (piso), último dia, passado ±, futuro, receita a receber, fatura manual ignorada, constante de limiares.

### `src/features/cards/selectors/cardCycle.ts`
`selectOpenCycle(card, today)` → `{ start, end, closingDate, dueDate, needsClosingDay }`; `projectCardBill(card, cycle, data)` → `{ launched, items, manual }`. Com `c`: `end` = dia `min(c, D)` deste mês se `today.day ≤ c`, senão do próximo; `start` = fechamento anterior + 1. `launched` = variáveis do cartão em [start,end] + fixas do cartão cujo `dueDay` cai no ciclo + parcelas do cartão no mês de `end`. Sem `c`: mês-calendário e `needsClosingDay`. Projeção "no mesmo ritmo" fica para depois (mostrar só o lançado, rotulado). Testes: dia c no ciclo atual, c+1 no próximo; c=31 em fevereiro; dez→jan; sem fechamento.

### Shell e telas (conforme prototipo-regua.html)
- `src/app/Shell.tsx`, `src/app/navigation.ts` (hash `#/hoje|lancamentos|compromissos|cartoes`, ignora `#import=`), `src/app/components/{BottomNav,SideNav,MonthStepper,CaptureBar,OverflowMenu}.tsx`. OverflowMenu: exportar, importar, tema, reset com confirmação na interface.
- `features/today/components/{TodayScreen,PaceHero,Ruler,OpenAccount,UpcomingList}.tsx`; microcopy em `features/today/i18n/pt-BR.ts`. Ruler: marcas do mês, agulha "hoje", leitura em texto.
- `features/expenses/components/{EntriesScreen,EntryRow}.tsx`: lista agrupada por dia, ações 44 px, "Excluído. Desfazer".
- `features/commitments/components/CommitmentsScreen.tsx`: segmentos Fixas/Parcelas/Receitas reaproveitando o CRUD; "Marcar como pago".
- `features/cards/components/{CardsScreen,CardBillCard,ClosingDayPrompt}.tsx`.
- `features/capture/components/{CaptureSheet,CaptureImpact}.tsx`: substitui `QuickCaptureBar` (Ctrl/Cmd+K mantido). Impacto: margem antes vs depois; "Sobram R$ Y no mês · R$ Q/dia"; aviso se piorar; Desfazer.
- Remover `features/summary/{Summary,SummaryDashboard}.tsx`, `AppTabs` e CSS mortos. Gráficos (lazy) num bloco recolhido "Por categoria" no fim de Hoje.

### Tokens
`src/styles/theme/tokens.css` reescrito com os tokens do Régua (canvas, surface, ink 1-3, brand, ok/warn/over + `-bg`/`-fill`, tipografia 12/14/16/20/28/48, espaços, raios 6/12/20, sombras, foco 3 px); claro em `:root`, escuro em `[data-theme='dark']`. CSS colocalizado por componente. Teste `src/styles/noHardcodedColors.test.ts` falha com `#hex`/`rgb(` fora de `tokens.css` (exceção documentada para cores de bancos).

### Pronto
Seletores testados; PaceHero nos 4 estados com texto e ícone; navegação com `aria-current`; CaptureImpact com aviso de piora; Hoje sem gráfico acima da dobra; toque ≥ 44 px; contraste AA. Não editar `src/features/capture/engine/**`.

---

## 3e. Fase 4 parcial: matriz da captura (paralela à 3d; só `src/features/capture/engine/**`)
- `engine/types.ts`: `CaptureExpected { amount?, date?, card?, category?, totalInstallments?, paymentMethod? }`; `CaptureExample` ganha `expected?`, `requiresReview?`, `tags?`; `CaptureContext.today?: string` opcional.
- `engine/matrix/{variable,fixed,installment,revenue,cardBill,markAsPaid,unknown}.ts` + `exampleMatrix.ts` concatenando. 155+ frases (~60 variáveis, 20 fixas, 22 parcelas, 20 receitas, 12 faturas, 12 baixas, 10 ambíguas; ≥ 20 com data explícita). Cobrir "R$", "1.234,56", "30 reais", "1k", "3x de 50", "em 10 vezes", sem acento, erros de digitação, apelido de cartão, "VR", "pet", "hoje", "ontem", "dd/mm".
- `engine/captureFixtures.ts`: contexto fixo `today: '2026-12-14'`, cartões (Nubank, Itaú, Inter, C6), alvos (luz, internet, salário).
- `engine/captureAccuracy.test.ts`: `ACCURACY_TARGETS = { intent: .95, amount: .98, explicitDate: 1, card: .92, category: .85, installments: .95 }`, métrica só sobre exemplos com o campo esperado. Intenção errada nunca com `confidence === 'high'`; `requiresReview` nunca high. Metas ainda não atingidas usam `ACCURACY_FLOOR` medido com TODO; intenção e valor precisam ser cumpridas. `console.table` das falhas.
- `captureContracts.test.ts`: aserções estruturais no lugar das exatas por exemplo.
- Correções guiadas por falhas: `dateParser` (hoje/ontem/anteontem com `context.today`, dd/mm, dd/mm/aaaa), `amountParser` ("1k", "mil", "reais", milhar), `installmentParser` ("3x de 50"), `cardMatcher` (aliases, acentos), `categoryClassifier` (léxico), `confidence`/`intentDetector` (rebaixar com sinais conflitantes). Cada correção com teste unitário.
- Risco de overfitting: reservar ~20 frases de holdout escritas depois das correções.
