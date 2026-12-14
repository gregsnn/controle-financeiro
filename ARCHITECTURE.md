# Arquitetura - V1

Este documento descreve a arquitetura atual do app web apos o roadmap de
deduplicacao. Ele deve ser usado como referencia para manutencao, novas features
e futuras refatoracoes.

---

## 1. Visao Geral

- **Stack:** React 18, TypeScript, Vite 8, Vitest, ESLint, Prettier.
- **UI:** React com componentes locais, `lucide-react` para icones e CSS modularizado por area.
- **Persistencia:** IndexedDB via Dexie; preferencias/metricas leves de captura usam `localStorage` best-effort.
- **Graficos:** Chart.js, carregado sob demanda.
- **Estado global:** Context API com reducers/funcoes puras de dominio e hooks de fachada.
- **Dominio:** app financeiro mensal baseado em despesas fixas, despesas variaveis, parcelamentos, receitas e overrides por mes.
- **Captura rapida:** entrada textual global, OCR de cupom/DANFE via `tesseract.js`, leitura de PDF textual via `pdfjs-dist`, XML NF-e/NFC-e, preview/revisao e executor por actions existentes.
- **Idioma principal:** pt-BR.

O principio central da V1 e: **o mes e derivado, nao armazenado como fonte de verdade**.

---

## 2. Estrutura Principal

```text
src/
  App.tsx
  main.tsx
  types.d.ts      # declaracao ambiente para imports `*.css`
  styles.css
  styles/
  app/            # shell da aplicacao
  features/       # um modulo por funcionalidade
    capture/
    expenses/
    revenues/
    installments/
    cards/
    summary/
  shared/         # codigo usado por mais de uma feature
    domain/
    selectors/
    state/
    crud/
    ui/
    hooks/
    lib/
```

### Regras de modulo

- Cada feature expoe sua API publica em `index.ts`; o shell (`app/`) importa
  apenas desses barrels.
- Uma feature nao importa outra feature. O que for usado por duas ou mais vai
  para `shared/`.
- `shared/` nunca importa de `features/` nem de `app/`.

### `app/`

```text
app/
  FinanceApp.tsx                 # composicao principal da tela
  index.ts                       # FinanceApp, FinanceProvider, useFinance
  components/                    # AppTabs, LoadingScreen, ErrorBoundary, ExportButton, ImportButton
  hooks/useHashImport.ts         # import de backup via link
```

### `features/`

```text
features/
  capture/
    components/                  # QuickCaptureBar, CaptureReviewModal
    engine/                      # parser, detector, preview, executor, preferencias, sugestoes, metricas
      ocr/                       # cupom/DANFE, PDF textual, XML NF-e/NFC-e
  expenses/
    ExpensesSection.tsx          # composicao Fixas + Variaveis
    fixed/                       # section, form, row, helpers, labels, hooks de despesas fixas
    variable/                    # VariableExpensesSection
  revenues/                      # section, form, row, helpers, labels, hooks de receitas
  installments/                  # section, form, row, helpers, labels, hook de parcelamentos
  cards/                         # CardBillsSection, EmptyBillsState, MonthNav, useCardDeleteReasons
  summary/
    SummaryDashboard.tsx, Summary.tsx, ChartEmpty.tsx, useSummaryMetrics.ts
    charts/                      # chartLoader, chartSeries, chartTheme, configs, useCharts
```

### `shared/`

```text
shared/
  domain/                        # tipos, constantes, reducers puros, factories, migracoes, overrides/
  selectors/                     # dados derivados e calculos (+ performance.test.ts transversal)
  state/                         # FinanceContext, hidratacao/persistencia e hooks de fachada
  crud/                          # CrudSection, RowActions, useCrud*, createFormHelpers, createSectionLabels
  ui/                            # inputs/, modals/, RuleSection, constantes de UI
  hooks/                         # useCardList, useDebounce
  lib/
    format/                      # currency, moneyInput
    persistence/                 # storage (Dexie), financeRepository, schema, exportData
    i18n.tsx, ids.ts, utils.ts, bankColors.ts
```

---

## 3. Camadas e Responsabilidades

### 3.1 Componentes

Componentes devem conter renderizacao e eventos de interface. Nao coloque regra
de negocio duradoura em componentes.

Principais grupos:

- `app/components/`: abas, tela de loading, `ErrorBoundary` e botoes de backup.
- `shared/ui/inputs/`: `Input`.
- `shared/ui/modals/`: `ModalShell`, `ConfirmModal`, `RuleModal`.
- `shared/ui/RuleSection.tsx`: tabela generica ordenavel usada pelas sections.
- `shared/crud/`: abstracoes compartilhadas pelas sections.
- `features/*/`: uma pasta por section (receitas, despesas, parcelamentos, cartoes).
- `features/capture/components/`: `QuickCaptureBar` e `CaptureReviewModal`.
- `features/summary/`: dashboard/resumo e estados vazios de graficos.
- `features/cards/CardBillsSection.tsx`: painel de faturas por cartao usado dentro da aba Cartoes.
- `features/cards/MonthNav.tsx`: wrapper legado/testavel que combina navegacao mensal e `CardBillsSection`.

### 3.2 Sections

As sections especificas ainda preservam as diferencas de dominio:

- `RevenuesSection`: receitas recorrentes e override mensal de valor.
- `ExpensesSection`: composicao de Despesas; exibe `Fixas` e `Variaveis`.
- `FixedExpensesSection`: despesas fixas, override mensal de valor, pago/no pago e cartao.
- `VariableExpensesSection`: despesas variaveis do mes, cadastro rapido em linha, preferencias locais e CRUD.
- `InstallmentsSection`: parcelamentos, cartao, pago/no pago, progresso e filtros
  de leitura dentro da aba Cartoes.

O shell comum foi extraido para `shared/crud/CrudSection.tsx`, que cuida de:

- `RuleSection`;
- abertura de modal de criacao/edicao;
- confirmacao de delete;
- `RuleModal`;
- `ConfirmModal`;
- `useCrudFormFlow`.

As sections continuam responsaveis por preparar dados derivados locais e renderizar
suas rows. `ExpensesSection` e uma camada de composicao para a linguagem de
produto de despesas, unindo fixas e variaveis. `InstallmentsSection` e a excecao
visual principal: ela preserva os mesmos hooks, modais, payloads e acoes do CRUD,
mas renderiza cards de progresso em vez da tabela generica porque parcelamentos
se beneficiam de leitura temporal. A ordenacao padrao e `Recentes`, colocando o
ultimo cadastro no topo; filtros intencionais permitem ver `Perto de quitar`,
`Maior parcela`, `Maior total` e `Menor restante`.

### 3.3 Capture

`features/capture/` concentra a reducao de friccao de entrada de dados. Componentes React
nao devem implementar parsing ou regra de decisao diretamente.

Arquivos principais (em `engine/`):

- `types.ts`: contratos de `CaptureDraft`, intents, preview e contexto.
- `parser.ts`: coordena parsers primitivos e aplica preferencias locais.
- `intentDetector.ts`: classifica destino provavel sem executar actions.
- `previewBuilder.ts`: monta resumo revisavel do draft.
- `executor.ts`: converte draft validado em actions existentes do app.
- `preferences.ts`: memoria local best-effort por descricao normalizada.
- `suggestions.ts`: sugestoes pos-captura que abrem revisao, sem salvar automaticamente.
- `metrics.ts`: contadores locais de uso da captura, sem envio externo.
- `ocr/receiptParser.ts`: leitura de imagem, texto, PDF textual e XML NF-e/NFC-e; parsing de total/data/emitente/produto/chave e draft revisavel.

Regras:

- parser nunca altera estado financeiro;
- OCR/XML/PDF nunca salvam direto;
- baixa/pagamento ambiguo exige revisao;
- executor deve chamar hooks/actions existentes, nao reducers diretamente;
- preferencias e metricas sao descartaveis e nao fazem parte do export/import financeiro.
- parcelamentos devem preservar o significado do valor capturado:
  `6x de 86,94` e valor de parcela; `521,64 em 6x` e valor total;
- datas historicas com ano explicito devem ser respeitadas;
- quando um parcelamento capturado tiver cartao com `closingDay`, o executor usa
  esse dia para definir se a primeira parcela cai no mes da compra ou no mes
  seguinte;
- quando nao houver `closingDay`, o executor ainda usa a aproximacao `dueDay - 6`
  como fallback para compatibilidade com cartoes antigos;
- o CTA pos-captura `Abrir em ...` so aparece quando o destino salvo e diferente
  da aba atual.

### 3.4 Domain

`shared/domain/` deve ser puro e sem React.

Arquivos importantes:

- `types.ts`: tipos centrais (`FinanceState`, `FixedExpense`, `Installment`, `Revenue`, etc.).
- `constants.ts`: constantes de dominio (`OVERRIDE_TYPES`, metodos de pagamento, cores canonicas).
- `stateReducers.ts`: funcoes puras que alteram `FinanceState`.
- `factories.ts`: defaults de criacao (`createDefaultFixedExpense`, `createDefaultRevenue`, `createDefaultInstallment`).
- `migrations.ts`: migracoes de dados legados.
- `normalizers.ts`: normalizacao de dados importados/legados.
- `overrides/`: repositorio/facade para month overrides.

### 3.5 Hooks

Hooks fazem a ponte entre UI, contexto e dominio. Os de estado ficam em
`shared/state/`; os especificos de uma feature ficam na propria feature.

Exemplos:

- `useFinanceActions`: fachada de acoes usadas pela UI.
- `useMonthOverridesActions`: operacoes mensais de overrides, faturas e pago/no pago.
- `useCharts`: ciclo de vida dos graficos.
- `useCardList`: normalizacao da lista dinamica de cartoes.
- `useCardDeleteReasons`: regras para impedir exclusao de cartao em uso.
- `useActiveFixedExpenses` e `useActiveRevenues`: filtros de itens ativos no mes.

### 3.6 Lib

`shared/lib/` contem utilitarios e infraestrutura:

- `persistence/storage.ts`: IndexedDB/Dexie.
- `persistence/financeRepository.ts`: contrato de repositorio.
- `persistence/schema.ts`: estado vazio e versao de schema.
- `format/currency.ts` e `format/moneyInput.ts`: formatacao e mascara monetaria.
- `utils.ts`: utilitarios de data/mes, `clone`, `resolvePaymentMethod`, `softDeleteItem`.
- `persistence/exportData.ts`: import/export via arquivo/link.
- `i18n.tsx`, `ids.ts`, `bankColors.ts`: idioma, geracao de IDs e cores de bancos.

O suporte aos graficos (`chartLoader.ts`, `chartSeries.ts`, configs e
`chartTheme.ts`, com tokens de Chart.js) fica em `features/summary/charts/`.

### 3.7 Selectors

`shared/selectors/` calcula dados derivados sem alterar estado:

- `buildMonth.ts`: constroi a visao mensal.
- `summarySelectors.ts`: dados do resumo, cards e graficos.
- `monthOverrideSelectors.ts`: seletores de overrides por mes.

---

## 4. Modelo de Dados

### 4.1 `FinanceState`

```ts
interface FinanceState {
  currentDate: Date;
  fixedExpenses: FixedExpense[];
  variableExpenses: VariableExpense[];
  installments: Installment[];
  revenues: Revenue[];
  monthOverrides: MonthOverride[];
  settings: Settings;
  meta: Meta;
}
```

### 4.2 Despesas Fixas

`FixedExpense` representa uma despesa recorrente. Na UI, ele aparece dentro da
aba **Despesas > Fixas**.

Campos principais:

- `id`
- `name`
- `amount`
- `dueDay`
- `category`
- `paymentMethod`
- `card`
- `active`
- `startMonth`
- `endMonth`
- `notes`

Remocao e soft-delete: a remocao define `endMonth` usando `softDeleteItem`.

### 4.3 Parcelamentos

`Installment` representa uma compra parcelada.

Campos principais:

- `id`
- `name`
- `totalInstallments`
- `currentInstallment`
- `installmentValue`
- `card`
- `category`
- `startMonth`
- `active`
- `closedAt`

Remocao e soft-delete: a remocao define `closedAt` usando `softDeleteItem`.

### 4.4 Cartoes e Faturas

`CardBillItem` representa um cartao cadastrado em `settings.cardBills`.

Campos principais:

- `id`
- `name`
- `color`
- `dueDay`
- `closingDay`

`id` deve permanecer estavel ao editar nome ou vencimento, porque despesas fixas,
despesas variaveis, parcelamentos e faturas referenciam cartoes por id.

`dueDay` e `closingDay` sao opcionais. O vencimento aparece nos cards de fatura.
O fechamento e usado pela captura de parcelamentos para inferir o primeiro mes
da compra quando houver data capturada. Se `closingDay` nao existir, a captura
mantem o fallback historico `dueDay - 6`.

### 4.5 Despesas Variaveis

`VariableExpense` representa uma despesa lancada em um mes especifico.

Campos principais:

- `id`
- `name`
- `amount`
- `date`
- `monthKey`
- `category`
- `paymentMethod`
- `card`
- `paid`
- `notes`

Despesas variaveis entram em `buildMonth`, resumo, graficos e regras de uso de
cartao. Elas nao usam soft-delete; exclusao remove o item mensal.

### 4.6 Receitas

`Revenue` representa uma receita do mes, recorrente ou pontual.

Campos principais:

- `id`
- `name`
- `baseAmount`
- `active`
- `startMonth`
- `paymentDay`
- `recurring`
- `endMonth`
- `notes`

`startMonth` e o mes de validade inicial no dominio. Na UI, o usuario informa o
dia de recebimento (`paymentDay`) e se a receita e recorrente. Receitas nao
recorrentes aparecem apenas no mes em que foram criadas. Receitas podem ter
override mensal de valor e status mensal recebido/previsto.

### 4.7 Overrides Mensais

`MonthOverride` guarda excecoes de um mes especifico:

- valor mensal de gasto fixo;
- valor mensal de receita;
- pago/no pago de gasto fixo;
- pago/no pago de parcela;
- recebido/previsto de receita;
- valor de fatura por cartao;
- pago/no pago de fatura.

Use `OVERRIDE_TYPES` para evitar strings soltas.

---

## 5. Fluxo de Dados

1. `FinanceProvider` hidrata o estado pelo repositorio/Dexie.
2. `FinanceApp` le estado e settings via contexto/hooks.
3. `buildMonth` deriva a visao do mes atual.
4. `useMonthOverridesActions` une overrides, faturas e eventos mensais.
5. `QuickCaptureBar` pode gerar `CaptureDraft`, abrir revisao ou executar action segura.
6. Sections renderizam dados derivados e disparam actions.
7. Reducers/factories atualizam o estado base.
8. Persistencia salva o estado no IndexedDB.

Regra importante: **nao salve a month view como dado primario**. Ela e sempre
derivada de `fixedExpenses`, `variableExpenses`, `installments`, `revenues` e
`monthOverrides`.

---

## 6. CRUD e Abstracoes Compartilhadas

A V1 usa um conjunto de helpers para evitar boilerplate:

- `useCrudState<TForm, TItem>`: estado de formulario, submit habilitado e delete.
- `useCrudModalState<T>`: estado dos modais de create/edit/delete.
- `useCrudFormFlow<TForm, TPayload>`: submit comum para create/edit.
- `createSectionLabels`: factory tipada para labels de section/modal/delete.
- `createFormHelpers`: factory tipada para empty form, edit form e payload.
- `CrudSection`: shell comum de `RuleSection` + modais.
- `RowActions`: acoes padrao de editar/excluir.
- `ModalShell`: wrapper visual compartilhado por modais.

Diretriz: quando criar uma nova section CRUD, reutilize esse conjunto antes de
adicionar uma nova variacao manual.

---

## 7. Estilos

Entrada global:

- `src/styles.css`

Organizacao atual:

- `styles/theme/`: tokens e variaveis.
- `styles/shared/`: utilidades compartilhadas, incluindo controles.
- `styles/navigation/`: mes, cartoes e navegacao.
- `styles/sections/`: cards, metricas, resumo e headers.
- `styles/forms/`: formularios, modais, inputs.

Regras:

- Evite duplicar base de botao/label.
- Use tokens existentes antes de criar novas cores.
- A linguagem visual atual segue a direcao FinFlow: topbar fixa, surfaces
  elevadas, accent verde, cards com `--shadow-surface`, tabs segmentadas e
  modais com backdrop escuro/blur.
- `--color-background-primary`, `--color-background-secondary`,
  `--color-background-elevated`, `--color-background-hover`,
  `--color-accent`, `--color-accent-strong`, `--color-accent-muted`,
  `--shadow-surface` e `--shadow-glow-accent` sao os tokens principais para
  novas superficies.
- Nao copie Tailwind, Next.js, mocks ou componentes do `finflow`; use-o apenas
  como referencia visual e adapte para os componentes/CSS locais.
- Para alertas orientativos, use os tokens `--color-alert-guidance-bg` e
  `--color-alert-guidance-border`; eles existem nos temas default e premium.
- A escala principal de espacamento vive em `styles/theme/tokens.css`:
  `--layout-gap-sm` (8px), `--layout-gap` (12px),
  `--layout-gap-section` (16px) e `--layout-gap-lg` (24px).
- Em shells, grids, cards e secoes, prefira esses tokens a valores soltos de
  espacamento.
- Microcopy de resumo deve priorizar clareza emocional: comunicar se o mes esta
  confortavel, apertado ou negativo antes de exibir detalhes tecnicos.
- Graficos devem ser apoio, nao a primeira resposta. Quando houver poucos dados,
  prefira estados compactos de insight; use Chart.js para comparacoes com
  diversidade suficiente.
- `ChartEmpty` deve permanecer como estado visual discreto, sem depender de emoji
  ou asset externo.
- Cards de parcelamento devem preservar progresso, valor mensal, parcela atual e
  status `Perto de quitar` sem alterar regra financeira.
- Ajustes mobile devem ser tratados com cuidado: a V1 nao foi originalmente
  desenhada mobile-first, entao validacao visual e obrigatoria quando houver
  mudanca responsiva.

---

## 8. Testes e Gates

Suite atual:

- Vitest + Testing Library + jsdom.
- Testes ficam ao lado do arquivo testado, com sufixo `.test.ts`/`.test.tsx`
  (ex.: `shared/selectors/buildMonth.ts` -> `shared/selectors/buildMonth.test.ts`).
- Testes que cobrem varios arquivos de uma pasta ficam nessa pasta
  (ex.: `features/capture/engine/captureParsers.test.ts`); fixtures compartilhadas
  de captura ficam em `features/capture/engine/captureFixtures.ts`.
- Stress tests: `shared/selectors/buildMonth.performance.test.ts` e o transversal
  `shared/selectors/performance.test.ts`.
- `vitest.config.ts` inclui `src/**/*.test.{ts,tsx}`.
- Setup em `vitest.setup.ts`.

Gates para qualquer mudanca relevante:

```bash
npm run lint
npm test
npm run build
```

Gates recomendados antes de fechar release:

```bash
./node_modules/.bin/tsc --noEmit --pretty false
git diff --check
```

Estado validado apos captura inteligente global:

- Durante a fase, `npm run lint`, `npm test`, `npm run build`,
  `tsc --noEmit --pretty false` e `git diff --check` passaram.
- Ultima suite completa registrada: 39 arquivos, 321 testes (apos mover os
  testes para junto do codigo).
- Apos os ajustes finais, testes focados passaram para captura/parcelamentos e
  `npm run build` passou.

---

## 9. Git, Hooks e Configuracao

Configuracao relevante:

- `.husky/pre-commit` roda `npm run lint && npm run test`.
- `package.json` possui `prepare` (`husky`) para configurar os hooks.
- `.editorconfig` na raiz define LF, newline final e indentacao de 2 espacos.
- A instalacao exige `npm install --legacy-peer-deps` (mesmo comando do deploy),
  por causa do conflito de peer entre `@vitejs/plugin-react@4` e `vite@8`.

Ressalvas atuais:

- `package-lock.json` deve permanecer versionado para permitir instalacao reprodutivel,
  especialmente apos a adicao de `tesseract.js`.
- `*roadmap*` esta ignorado por `.gitignore`, entao documentos como
  `roadmap-deduplicacao.md` e `ROADMAP_PHASE5_ANALYSIS.md` nao sao rastreados.
- `tsconfig.tsbuildinfo` nao e mais versionado (`*.tsbuildinfo` no `.gitignore`).
- Deploy: unico caminho e o workflow `.github/workflows/deploy.yml`, que faz build
  e publica `dist/` via `actions/deploy-pages` a cada push na `master`. Nao ha
  mais pasta `docs/` versionada nem script `npm run deploy`.

---

## 10. Warnings Conhecidos

Com `vite@8` e `@vitejs/plugin-react@4.7.0`, o build/test emite warnings sobre
React plugin, esbuild/Oxc e Rolldown.

Estado atual:

- os warnings nao quebram build;
- a recomendacao tecnica e atualizar `@vitejs/plugin-react` para uma versao
  compativel com Vite 8;
- nao migrar para `@vitejs/plugin-react-oxc`, pois o pacote foi deprecado em favor
  do proprio `@vitejs/plugin-react`.

Tratar essa atualizacao em uma mudanca separada.

---

## 11. Convencoes de Implementacao

- Mantenha mudancas pequenas e focadas.
- Imports relativos sem extensao (`'./utils'`, nunca `'./utils.js'`/`'./utils.ts'`).
- Testes novos ficam ao lado do arquivo testado (`foo.ts` -> `foo.test.ts`).
- `types.d.ts` guarda apenas declaracoes ambiente realmente usadas (hoje `*.css`);
  nao duplique ali tipos de modulos TS, que ja tem tipos proprios.
- Preserve compatibilidade com dados persistidos no IndexedDB.
- Nao duplique regra de negocio em componentes.
- Prefira selectors/factories/hooks compartilhados quando houver padrao repetido.
- Evite `as any`; se precisar, documente o motivo ou melhore o tipo.
- Evite logs de debug em fluxo de usuario.
- Nao use `test.skip` para mascarar falhas.
- Se alterar comportamento financeiro, crie ou atualize testes.
- Se alterar UI sensivel, valide visualmente.

---

## 12. Regras Obrigatorias para IA

Estas regras sao bloqueantes para qualquer IA ou agente automatizado trabalhando
no projeto.

### 12.1 Escopo e Seguranca

- Trabalhe dentro deste repositorio salvo pedido explicito em contrario.
- Nao reverta alteracoes do usuario sem autorizacao explicita.
- Antes de editar, leia o contexto real dos arquivos afetados.
- Nao apague testes, dados, configuracoes ou arquivos de roadmap sem confirmar.
- Nao use comandos destrutivos (`git reset --hard`, checkout forcado, deletes recursivos) sem pedido claro.
- Se encontrar alteracoes inesperadas no worktree, trate como trabalho do usuario e preserve.

### 12.2 Arquitetura

- Nao coloque regra de negocio duradoura em componentes de UI.
- `domain/` deve permanecer puro e sem imports de React.
- Calculos e dados derivados devem ficar em `selectors/`, `domain/` ou `lib/`.
- Persistencia deve passar pelo repositorio/storage existente.
- Reutilize `CrudSection`, `ModalShell`, `useCrudState`, `createFormHelpers` e `createSectionLabels` antes de criar novo boilerplate.
- Nao duplique constantes, formatadores, factories, helpers de cartao ou logica de override.
- Evite `as any`; se for inevitavel, documente o motivo e limite o escopo.

### 12.3 Dados e Compatibilidade

- O mes e derivado, nao fonte de verdade.
- Nao altere o formato persistido no IndexedDB sem migracao compativel.
- Preserve `FinanceState`, `settings`, `meta` e `schemaVersion` com cuidado.
- Mudancas em import/export precisam manter compatibilidade com backups existentes.
- Regras de soft-delete devem usar `softDeleteItem` ou manter comportamento equivalente.

### 12.4 Testes e Validacao

- Mudanca de comportamento exige teste novo ou teste atualizado.
- Bug fix exige teste de regressao quando for razoavel reproduzir.
- Nunca use `test.skip`, `it.skip`, `describe.skip`, `@ts-ignore` ou logs de debug para contornar problema.
- Antes de concluir, rode no minimo:

```bash
npm run lint
npm test
npm run build
```

- Para fechamento de release ou refatoracao ampla, rode tambem:

```bash
./node_modules/.bin/tsc --noEmit --pretty false
git diff --check
```

- Se algum gate falhar, a tarefa nao esta concluida.

### 12.5 UI e UX

- Preserve o comportamento atual de navegacao por mes, abas, modais, faturas e edicao.
- Alteracoes visuais relevantes exigem validacao visual.
- Mobile nao foi desenhado como prioridade inicial; nao faca refatoracao mobile ampla junto de ajustes pequenos.
- Evite texto de ajuda ou explicacoes novas dentro da UI sem necessidade de produto.

### 12.6 Documentacao

- Atualize `ARCHITECTURE.md`, roadmap ou `SESSION_PROGRESS.md` quando mudar arquitetura, fluxo, regra ou ressalva importante.
- Registre decisoes e trade-offs quando uma abstracao nova for criada.
- Se a tarefa ficar incompleta, documente exatamente o que falta e quais gates passaram.

---

## 13. Comandos

```bash
npm run dev       # dev server
npm run build     # build de producao
npm run preview   # preview do build
npm test          # suite Vitest
npm run lint      # ESLint
npm run lint:fix  # ESLint com fix
npm run format    # Prettier em TS/TSX/CSS
```

---

## 14. Estado da V1

O roadmap de deduplicacao foi concluido ate a Fase 6:

- tipos e constantes centralizados;
- utilitarios duplicados consolidados;
- CSS repetido reduzido;
- CRUD hooks/form helpers/labels compartilhados;
- sections migradas para `CrudSection`;
- modais compartilhando `ModalShell`;
- defaults de criacao centralizados em factories;
- soft-delete centralizado em `softDeleteItem`.

Depois disso, a fase de produto/captura inteligente tambem foi fechada:

- despesas variaveis entraram no dominio, resumo, graficos e aba Despesas;
- cartoes ganharam `dueDay`, edicao e protecao de exclusao por uso;
- captura global interpreta despesas, receitas, faturas, baixas e parcelamentos;
- OCR/arquivos fiscais entram como fonte de captura revisavel;
- parcelamentos ganharam cards de progresso, total pago/total da compra,
  filtros e ordenacao padrao por recentes;
- captura de parcelamento trata valor de parcela vs valor total, data historica
  e virada inferida por vencimento do cartao.
