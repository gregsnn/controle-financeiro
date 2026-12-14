# Spec: Reestruturação do Controle Financeiro

Versão 1.0 · 14/12/2026 · Dono: Greg · Status: rascunho para aprovação

## Problema

O Controle Financeiro (React 18 + Vite + TS, Dexie/IndexedDB, GitHub Pages) é um app pessoal com três falhas:

1. **Não responde à pergunta central.** Ao abrir o app, Greg quer saber se ainda tem margem de gasto até o fim do mês ou se já passou do que deveria. O app mostra totais e gráficos, mas não mostra margem nem ritmo. Sem teto definido, ele só percebe o excesso quando vê a fatura no banco, e aí o mês já está perdido.
2. **Os dados ficam presos num navegador.** Tudo fica no IndexedDB de um aparelho só, então não dá para lançar no celular e consultar no computador.
3. **A base é frágil.** Há bugs que perdem ou corrompem dados (corrida entre import e save, datas em UTC, export que lê do disco, reset que deixa o estado nulo). Há 141 erros de `tsc` que ninguém vê, o CI só faz deploy, o estado re-renderiza tudo, cada mudança regrava as 7 tabelas e o CRUD existe em três versões diferentes.

A captura rápida (texto e OCR) é o ponto forte e reduz o atrito de registrar gastos, mas os erros de interpretação desgastam justamente o hábito que sustenta o app.

## Objetivos

1. **Urgência em até 3 segundos:** a tela inicial mostra quanto ainda pode ser gasto no mês, quanto por dia e um estado verde, amarelo ou vermelho.
2. **Zero perda de dados** em import, export, reset e lançamentos noturnos, com testes cobrindo cada caso.
3. **Base confiável:** `tsc` estrito com `src` incluído, lint e testes no CI, bloqueando o deploy.
4. **Captura precisa:** pelo menos 95% de acerto de intenção numa matriz de 150 frases ou mais, medido no CI.
5. **Pronto para vários aparelhos:** persistência atrás de uma interface de repositório, para ligar o sync sem retrabalho.

## Não-objetivos

- **Multiusuário nesta entrega.** Contas para os amigos (até ~10 pessoas) dependem do backend futuro (ver Fase 2). Agora só se evita fechar esse caminho.
- **Open Finance ou integração bancária.** Custo e manutenção não se justificam; captura e OCR cobrem a entrada.
- **Meta de poupança.** O que sobrar vai para a poupança. A meta pode ser revista depois que a margem estiver em uso.
- **Outros idiomas.** Só pt-BR; a estrutura fica pronta e o en-US sai.
- **Detalhe visual.** Layout, cores e tipografia são da etapa de design. Esta spec define só princípios.
- **App nativo.** Continua web/PWA no GitHub Pages.

## Persona e uso

**Greg, usuário principal.** No futuro, amigos também (até ~10 pessoas). Tem salário e freelas, usa mais de um cartão de crédito e compra parcelado. Não define orçamento e reage tarde. No celular, lança gastos na hora com texto ou foto. No computador, revisa o mês, cadastra fixas e parcelas e faz backup.

- Quero abrir o app e ver se estou acima do ritmo, para frear enquanto ainda dá tempo.
- Quero lançar "uber 32 pix" e ver na hora quanto sobra no mês, para sentir o impacto do gasto.
- Quero ver a fatura projetada de cada cartão até o fechamento, para não levar susto.
- Quero lançar no celular e ver no computador.
- Quero exportar e importar um backup sem perder nada.

## Margem do mês: fórmulas

Mês de referência `M`. As datas são sempre locais (America/Sao_Paulo).

| Símbolo | Definição |
|---|---|
| `D`, `d` | dias do mês; dia de hoje (só no mês corrente) |
| `R` | receitas previstas para `M` (ativas, com override de valor), recebidas ou não |
| `R_rec` | parte de `R` já marcada como recebida |
| `F` | despesas fixas ativas em `M` (com override), pagas ou não |
| `P` | parcelas que vencem em `M` |
| `L` | **livre para gastar** = `R − F − P` |
| `V` | despesas variáveis de `M` (`monthKey = M`), em qualquer meio de pagamento |
| `S` | **sobra** = `L − V` |
| `dr` | dias restantes contando hoje = `D − d + 1` |
| `Q` | **pode gastar por dia** = `max(S, 0) / dr` |
| `E` | gasto esperado até hoje = `L × max(d, 3) / D` (o piso de 3 dias evita vermelho falso no início do mês) |
| `r` | ritmo = `V / E`, só quando `L > 0` |

**Estados no mês corrente:**

- **Verde:** `S ≥ 0` e `r ≤ 1,00`.
- **Amarelo:** `S ≥ 0` e `1,00 < r ≤ 1,20`; ou `S < 10% de L` com `dr > 3`.
- **Vermelho:** `S < 0` ou `r > 1,20`.

Os limiares ficam numa constante única com teste.

**Mensagem principal:** "Você pode gastar R$ Q por dia até o dia D". Quando estoura: "Você passou R$ |S| do que podia. Gaste só com o essencial".

**Casos de borda:**

- **Sem receita (`R = 0`):** estado neutro, sem cor, com a ação "Cadastre sua receita".
- **Mês já negativo (`L ≤ 0`):** vermelho sem ritmo, com "Fixas e parcelas superam suas receitas em R$ |L|".
- **Receita ainda não recebida:** a margem usa `R` e mostra "R$ (R − R_rec) a receber". A opção de contar só o recebido é P1.
- **Mês passado:** fechamento ("Sobrou R$ S" ou "Faltou R$ |S|"), com cor só pelo sinal e sem `Q`.
- **Mês futuro:** projeção (`L` e `L/D` por dia), sem ritmo.
- **Fatura com valor manual:** não entra em `F`, `P` ou `V`, para não contar duas vezes. Se for maior que a projetada, aparece "R$ X não lançados" (P1).

**Decisão:** a margem segue a **competência** (data da compra). Uma compra no crédito consome a margem do mês em que foi feita, não a do mês de pagamento. A exceção são as parcelas, que contam no mês de vencimento.

**Fatura projetada:** num cartão com `closingDay = c`, o ciclo aberto vai do dia seguinte ao último fechamento até o próximo dia `c`. A projeção soma variáveis e fixas pagas com o cartão dentro do ciclo, mais as parcelas daquele cartão. Sem `closingDay`, usa o mês-calendário e pede que o fechamento seja informado.

## Requisitos funcionais por fase

### Fase 0: base e segurança dos dados

- **P0. Datas locais:** um utilitário único substitui todo uso de `toISOString()` para obter dia ou mês. *Aceite:* um lançamento às 23h30 BRT de 14/12 fica com a data 2026-12-14.
- **P0. Import sem corrida:** o import grava pelo repositório, espera a escrita terminar e só então atualiza o estado, sem `setTimeout` nem reload. *Aceite:* 100% dos registros aparecem no IndexedDB logo após o import, e nenhum save debounced o sobrescreve.
- **P0. Export do estado em memória**, com flush do que estiver pendente. *Aceite:* uma edição feita 100 ms antes aparece no arquivo.
- **P0. Reset seguro:** o reset volta a um estado vazio válido (uma única definição) e as ações continuam funcionando.
- **P0. Import validado:** todas as tabelas são validadas, inclusive `monthOverrides`. Se algo for inválido, o arquivo inteiro é rejeitado, sem escrita parcial. `upsertMonthOverride` grava só os campos do tipo.
- **P0. Normalizador preserva valores:** categorias e meios desconhecidos são mantidos, em vez de virarem "OUTRO" ou "Boleto". *Aceite:* um round-trip com "Pet" e "VR" preserva os dois.
- **P0. Bugs visuais:** o card "Fatura Inter" não aparece mais duplicado (chave pelo id do cartão) e o botão do header ganha ícone e rótulo acessível no mobile.
- **P1:** lembrete de backup depois de 30 dias sem export.

### Fase 1: arquitetura

Os requisitos estão em "Requisitos técnicos". O comportamento para o usuário não muda. *Aceite:* editar uma despesa não re-renderiza as abas inativas.

### Fase 2: dados prontos para multi-dispositivo e multiusuário

Direção definida pelo Greg: no futuro, um backend próprio em Java (ou linguagem equivalente, comum no meio bancário) com um banco simples para até ~10 pessoas, porque amigos também vão usar o app. Essa é uma entrega futura, com conversa própria. Nesta entrega o objetivo é não criar trabalho que será jogado fora e deixar o frontend pronto para plugar essa API.

- **P0. `FinanceRepository`** com operações por entidade (`list`, `put`, `delete`, `observe`). Implementação local com Dexie, e contrato pensado para uma API REST futura: ids estáveis em string, `updatedAt` em toda entidade, exclusão lógica (`deletedAt`) e nenhuma regra de negócio dentro da persistência. *Aceite:* nenhum componente importa Dexie direto; trocar a implementação exige mexer só em `shared/lib/persistence`.
- **P0:** export e import continuam como backup, independentes do provedor, e leem o estado em memória.
- **P1, interino até o backend:** levar os dados do computador para o celular por QR code ou link, com confirmação e sem corrida com o salvamento.
- **Futuro (fora desta entrega):** backend Java (ex.: Spring Boot) + PostgreSQL, contas de usuário com dados isolados por pessoa, sync com o cliente offline-first, migração dos dados locais sem perda (backup automático, envio, conferência de contagem e soma por tabela).

### Fase 3: margem do mês e redesenho

- **P0. Painel de margem** na tela inicial: `S`, `Q`, cor, mensagem, barra `V` contra `E` e detalhamento `R − F − P − V`. *Aceite:* testes do seletor para cada caso de borda e testes de componente para os quatro estados.
- **P0. Fatura projetada por cartão**, com fechamento e vencimento. *Aceite:* uma compra no dia `c` entra no ciclo atual e uma no dia `c+1` entra no próximo.
- **P0. Impacto pós-lançamento:** depois de salvar pela captura, aparece "Sobram R$ Y no mês · R$ Q/dia", com aviso se o estado piorar.
- **P0. Navegação mobile first** com no máximo 4 destinos. Proposta: Hoje, Lançamentos, Compromissos (fixas, parcelas, receitas) e Cartões. Export, import e configurações ficam num menu secundário.
- **P0. Lista de despesas no lugar da tabela**, com ações em contraste AA e área de toque de 44 px.
- **P1:** busca e filtros, opção de contar só a receita recebida e aviso de fatura manual divergente.

### Fase 4: captura rápida mais precisa

- **P0.** Ampliar `src/features/capture/engine/exampleMatrix.ts` de 10 para pelo menos 150 frases reais anonimizadas, com a intenção e os campos esperados.
- **P0. Teste de acurácia no CI**, que falha abaixo destas metas: intenção ≥ 95%, valor ≥ 98%, data explícita 100%, cartão ≥ 92%, categoria ≥ 85%, parcelas ≥ 95%. Nenhuma frase ambígua pode ser salva errada sem passar pela revisão.
- **P0. Fluidez:** frases com confiança alta são salvas com 1 toque. Na revisão, só os campos duvidosos ficam destacados.
- **P1. OCR:** pelo menos 20 fixtures de recibos e faturas, com acerto de valor total ≥ 90%.
- **P1. Aprendizado local:** as correções feitas na revisão (categoria, cartão) passam a valer como preferência, partindo do `preferences.ts`.

### Fase 5: teto por categoria (P2)

Teto opcional por categoria, com o mesmo cálculo de ritmo. Isso exige que categorias sejam entidades com id. A Fase 1 não deve fechar esse caminho.

## Requisitos técnicos

- **Tipos:** `tsconfig` com `src`, `strict` e `noImplicitAny`. Zerar os 141 erros (começando por `stateReducers.ts`), remover os `as any` do `FinanceApp.tsx` e alinhar `@types/react` ao React 18 para acabar com o `--legacy-peer-deps`.
- **CI:** `npm ci`, `tsc --noEmit`, `eslint`, `vitest run` e `vite build` em todo push e PR. O deploy depende dos cinco. O `npm audit` não pode ter vulnerabilidade crítica.
- **Estado:** stores separados para estado e ações, com ações estáveis e seletores memoizados consumidos por fatia (`useSyncExternalStore` ou equivalente). Eliminar a cadeia `useFinanceActions → useFinance → createActions → stateReducers` e as factories que rodam duas vezes.
- **Persistência:** escrita incremental só da entidade alterada. Flush em `visibilitychange`/`beforeunload`, registrado uma única vez. Evoluir o `IFinanceRepository` atual de `loadState/saveState` para operações por entidade.
- **CRUD unificado:** um só padrão (lista, formulário e confirmação) para fixas, receitas, parcelas e variáveis. Dividir `VariableExpensesSection` (534 linhas) e `CardBillsSection` (592) em componentes de até cerca de 200 linhas. `cardLabelMap` e `PAYMENT_METHODS` passam a ter uma única fonte em `shared/domain`.
- **Código morto:** remover `MonthNav` e o teste, `ImportButton`, `useDebounce`, `window.exportFinanceData`, `overlayscrollbars` e o tema "premium".
- **Pastas:** `features/<x>/{components,hooks,selectors,i18n}`, `shared/{domain,persistence,ui,lib}` e `app` só com shell e navegação.
- **i18n leve:** dicionários pt-BR por feature, `t()` tipado e formatação via `Intl` centralizada. Um idioma novo deve exigir só arquivos novos.
- **Bundle:** ícone com no máximo 50 kB (hoje são 1,4 MB), chunk inicial abaixo de 180 kB gzip, Chart.js e o worker do pdf.js carregados sob demanda.
- **Estilos:** tokens em variáveis CSS, sem cores hardcoded, e `month-nav.css` (727 linhas) dividido por componente.

## Requisitos de UX (princípios)

1. **A margem vem primeiro:** um número, uma frase e uma cor. Nenhum gráfico acima da dobra.
2. **A cor tem significado:** verde só para "no ritmo" e "pago", amarelo para atenção, vermelho para estouro. Ações e marca usam uma cor neutra própria.
3. **Urgência sem sermão:** tom direto, sempre com uma ação concreta ("gaste só com o essencial").
4. **Registrar em menos de 5 segundos:** a captura fica a 1 toque, em qualquer tela.
5. **Mobile first.** No desktop, o espaço extra serve para revisar (lista e detalhe lado a lado), não para esticar cards.
6. **Identidade própria:** o Nubank é referência de clareza, não um modelo a copiar. Evitar o visual de dashboard genérico e efeitos exagerados.
7. **Acessibilidade:** contraste AA, área de toque de 44 px e cor sempre acompanhada de texto ou ícone.

## Métricas de sucesso

Medidas localmente, com contadores no próprio IndexedDB e em `captureMetrics`, sem analytics externo.

**Curto prazo (2 a 4 semanas):**

- App aberto em pelo menos 5 dias por semana.
- Lançamentos em pelo menos 4 dias por semana.
- Pelo menos 70% das capturas salvas sem edição na revisão (meta ideal: 80%).
- Matriz no CI com intenção ≥ 95% e valor ≥ 98%.
- Nenhuma perda de dados.

**Longo prazo (3 meses):**

- Pelo menos 2 de 3 meses fechados com `S ≥ 0`.
- Gasto variável médio pelo menos 10% abaixo da média dos 3 meses anteriores.
- Fatura projetada a no máximo 5% da fatura real do banco.
- Com o sync ligado, pelo menos 30% dos lançamentos feitos no celular.

## Riscos e mitigação

| Risco | Mitigação |
|---|---|
| A refatoração perde dados | Fase 0 primeiro, testes de round-trip, backup antes de migrar o schema |
| Margem errada (dupla contagem) gera desconfiança | Seletor puro, testes por caso de borda, detalhamento visível |
| Vermelho constante vira ruído | Limiares configuráveis, piso de 3 dias, revisão depois de 1 mês |
| O backend futuro exige mudar o contrato de dados | Repositório trocável, export/import sempre disponíveis, dados locais offline |
| A matriz maior revela muitos erros | O CI começa no valor medido e sobe até a meta, sem regredir |
| O redesenho chega antes do design | A Fase 3 entrega estrutura e tokens; o visual final entra depois |

## Questões em aberto

1. **Backend e sync (decisão futura do Greg).** Direção: backend próprio em Java ou equivalente, banco para até ~10 usuários. Pendente: linguagem/framework, hospedagem (custo zero ou baixo), autenticação e se o sync é offline-first. Alternativas interinas avaliadas: Dexie Cloud grátis (limite de 3 usuários, não atende os amigos) e Supabase (pausa após 7 dias sem uso). Recomendação: não adotar nenhuma delas agora, para não migrar duas vezes.
2. **Competência ou caixa no crédito (Greg).** A spec assume competência. Rever depois de 1 mês de uso.
3. **Limiares do semáforo (dados de uso).** Os valores 1,00/1,20, 10% e o piso de 3 dias são hipóteses.
4. **Nomes e número de abas (design).**
5. **Origem das 150 frases (Greg):** histórico real anonimizado ou frases escritas à mão.
6. **Cartões sem dia de fechamento (Greg):** perguntar no primeiro uso ou estimar (vencimento menos 7 dias).

## Plano de fases e escopo desta entrega

| Fase | Conteúdo | Nesta entrega |
|---|---|---|
| 0. Base e dados | bugs de dados, datas, CI, tipos, bugs visuais | **Sim** |
| 1. Arquitetura | estado, CRUD, persistência, repositório, pastas, i18n, bundle | **Sim** |
| 2. Dados prontos para backend | repositório com contrato de API, transferência por QR | **Parcial:** o backend Java fica para uma entrega própria |
| 3. Margem e redesenho | painel, fatura projetada, impacto, navegação | **Sim** (o visual final vem da etapa de design) |
| 4. Captura | matriz com 150 frases ou mais, acurácia no CI, correções de parser | **Parcial:** OCR e aprendizado ficam para depois |
| 5. Teto por categoria | P2 | Não |

**Por que essa ordem:** refatorar em cima de bugs de perda de dados multiplica o risco, por isso a Fase 0 vem primeiro. O sync depende de escrita incremental e de um repositório trocável, o que coloca a Fase 1 antes da 2. A margem já entrega valor num aparelho só e não depende de decisão externa, então vem antes do sync ativo. E o retorno de impacto depois do lançamento só convence se o lançamento for confiável, por isso a captura melhora junto com a Fase 3.

**Critério de pronto:** CI verde (`tsc`, lint, testes, build); todos os P0 das Fases 0, 1 e 3 atendidos; matriz com 150 frases ou mais e as metas de intenção e valor no CI; `FinanceRepository` usado por todo o app, com uma nota curta de como plugar uma API remota.
