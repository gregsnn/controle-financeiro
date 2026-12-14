# Crítica de design: Controle Financeiro (estado atual)

Escopo: desktop 1366 px e mobile 390 px, temas claro e escuro, estado vazio e captura rápida. Base: screenshots em `/tmp/shots/` e código em `src/styles/**`, `src/app/**` e `src/features/**`. Categorias "OUTRO"/"Boleto" são bug de dados conhecido e ficam fora da análise.

## 1. Primeira impressão (2 s)
O olho vai direto ao **"SALDO PREVISTO R$ 5.473,70"** em verde, e isso é bom: já existe um número herói. Só que ele responde à pergunta errada. O saldo é receitas menos despesas do mês inteiro e não diz se o usuário **está no ritmo** nem **quanto pode gastar por dia**. A frase "Seu mês ainda tem margem." é calma demais para quem precisa sentir urgência. No estado vazio, **R$ 0,00 aparece em verde** com "positivo, mas com pouca folga" (`empty-desktop.png`), o que se contradiz. A sensação geral é de um painel administrativo limpo, mas genérico (cards brancos, verde Tailwind `#16a34a`, tabela), e não de um app pessoal com personalidade.

## 2. Hierarquia
- **Resumo**: herói, depois 2 KPIs (Receitas e Despesas, que repetem os números do herói), depois 4 cards de fatura, depois o donut e as parcelas. São três camadas seguidas com o mesmo peso visual (card branco, rótulo caixa-alta de 10–11 px, número de 20–28 px), sem respiro entre "o que importa hoje" e "detalhe".
- O valor **R$ 8.700,00 aparece 3 vezes** no Resumo (herói, KPI e Receitas). É redundância que rouba espaço da margem diária.
- O **donut** ocupa meia tela e não tem legenda visível acima da dobra. Em finanças pessoais, uma lista ordenada com barra horizontal se lê mais rápido.
- **Cartões**: os cards de banco saturados (roxo/laranja com sombra colorida) são o elemento mais forte da tela, mas não mostram valor nenhum ("+ Incluir fatura"). A ênfase está invertida.

## 3. Usabilidade por tela
- **Resumo**: aparecem "Fatura Inter" duplicadas e uma terceira "Fatura Inter" sem fatura (`desk-Resumo.png`), e não fica claro se são cartões, meses ou parcelas. "Abatimento/Restante R$ 0,00" é jargão. Não existe projeção até o fechamento.
- **Despesas**: a tabela desktop tem o **valor editável inline** em vermelho dentro de um input (`row-actions.css .month-amount-input`), o que deixa ambíguo se aquilo é dado ou campo. "Editar/Excluir" ficam quase invisíveis. O status "Pendente" parece pílula informativa, mas é um toggle clicável, sem affordance.
- **Cartões**: misturar faturas e parcelamentos na mesma aba deixa a tela longa. Os filtros "Recentes / Perto de quitar / Maior parcela…" são cinco opções para, tipicamente, 1 a 5 itens.
- **Receitas**: três KPIs grandes para dois lançamentos. No mobile eles empurram a lista para baixo da dobra (`mob-Receitas.png`).
- **Captura rápida** (o diferencial): ela está escondida atrás de um ícone de raio e, quando abre, **empurra toda a página** para baixo, em vez de aparecer como sheet ou barra fixa. O preview interpretou "mercado 230 nubank 3x" como "mercado 230 – R$ 230,00" sem mostrar o cartão nem as 3x. Depois de salvar, o feedback é só "✓ Salvo" mais um botão solto "Abrir em Cartões" posicionado **acima das abas** (`desk-captura-revisao.png`). Falta o impacto ("sobram R$ Y no mês"). O botão "Cupom" (OCR) tem o mesmo peso de "Capturar", e no mobile os dois viram blocos de largura total.
- **Export**: o fluxo usa `alert/confirm/prompt` nativos (`ExportButton.tsx`), destoando do resto da UI.

## 4. Consistência / sistema visual
- **Tokens incompletos**: `tokens.css` define cores, 3 raios e 4 gaps, mas **não define escala tipográfica**. O CSS tem **13 tamanhos de fonte diferentes** (9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 26, 28, 40 px), dispersos em `month-nav.css` (727 linhas, com estilos de cartões dentro de "navigation") e `responsive.css` (669 linhas).
- **Pesos**: há 37 ocorrências de `font-weight: 800`, além de 850 e 900. Quase tudo é "extra-bold", então nada se destaca.
- **Raios**: 999px aparece 44 vezes, junto com 3, 4, 6, 8, 10, 11, 12, 14, 16 e 18 px. Os tokens `--border-radius-*` são pouco usados.
- **Cor sem semântica**: verde serve ao mesmo tempo como **marca** (aba ativa, botões "Novo…", logo), **receita** e **positivo**. Vermelho marca qualquer despesa, até as normais e já previstas (Aluguel em vermelho), então o vermelho deixa de sinalizar perigo. "Pago" aparece em **vermelho** e "A pagar" em **laranja** (`--color-summary-paid/payable`), uma inversão confusa. "A receber" usa azul info. Tokens de banco (`--color-pill-san/nub`, `--color-card-nubank`) vivem no tema global.
- **Componentes**: existem três padrões de segmented control (abas principais, Fixas/Variáveis, Categorias/Cartões) e dois de status toggle (`.table-status-toggle`, `.installment-paid-toggle`), cada um com estilo próprio.
- **Data**: "Dezembro **De** 2026", porque `toCapitalized()` em `shared/lib/utils.ts:43` capitaliza todas as palavras.

## 5. Acessibilidade (WCAG AA)
Contrastes calculados sobre fundo branco:
| Par | Razão | AA texto normal (4,5) |
|---|---|---|
| `--color-text-tertiary` #94a3b8 | 2,56:1 | Falha (usado em subtítulos, "Restante", "2 recorrentes") |
| `.edit/.del` tertiary × opacity 0,72 | ~1,9:1 | Falha grave |
| Texto branco em `--color-accent` #16a34a (aba ativa, CTAs 11–13 px bold) | 3,3:1 | Falha |
| Verde #16a34a como texto ("Seu mês ainda tem margem", valores) | 3,3:1 | Falha em texto pequeno |
| Laranja "A pagar" #ea580c | 3,56:1 | Falha |
| Pílula "Pendente" (`.installment-paid-toggle.pending`, #f59e0b sobre âmbar 10%) | ~1,9:1 | Falha grave |
| `--color-text-secondary` #64748b | 4,76:1 | Passa por pouco (4,4:1 sobre o canvas: falha) |

- **Toque**: alturas mínimas de 28–38 px (`min-height: 34px` ×8, 30px ×6). No mobile, o botão de excluir cartão tem 34×30 px e os botões de topo 34 px. Os botões "Editar/Excluir" têm `padding: 5px 8px` e fonte de 11 px, com cerca de 21 px de altura. Nenhum chega a 44 px.
- **Foco**: só existem 3 regras `:focus-visible`. Vários inputs usam `outline: none` com sombra de 2 px a 10% de opacidade (`row-actions.css:76`, `form-grid.css:45`), o que equivale a foco invisível. Abas, chips e toggles não têm foco próprio.
- **Rótulos**: no mobile, o botão Exportar aparece como um **círculo vazio**, e o excluir cartão também (`responsive.css:66–77, 474–484`: `color: transparent` com overflow faz o ícone sumir). O usuário de leitor de tela recebe o texto, mas o usuário vidente não vê nada. O toggle de status não expõe `aria-pressed`.
- O significado depende só da cor (verde/vermelho), sem ícone nem texto de apoio.

## 6. Mobile
Não é mobile-first: é desktop empilhado. As abas viram uma **grade 2×2 no topo** (fora do alcance do polegar), o seletor de mês ocupa 44 px de altura logo abaixo do header, e o primeiro número útil só aparece em y ≈ 300 px. A captura não está ao alcance do polegar (ícone de 34 px no canto superior). As listas em card com "Detalhes" escondem as ações atrás de um tap extra. Falta bottom nav e FAB/barra de captura fixa.

## 7. Copy / microcopy
- Acentos faltando em rótulos: "TOTAL DO MES", "JA RECEBIDO", "PARCELAS DESTE MES" (`RevenuesSection.tsx:88,92`, `SummaryDashboard.tsx:294`). Os testes fixam o erro.
- "Exportar Link" e "Abrir em Cartões" usam Title Case de inglês. "Enter salva direto." é técnico e inútil no mobile.
- "Sem fatura lançada" se repete em vários cards. "Abatimento" é jargão.
- O tom é neutro e passivo. Para urgência sem sermão, o ideal são frases com número e prazo ("R$ 82/dia até 31/12").
- A caixa-alta em rótulos de 9–11 px (`controls.css` com `--label-xs-size: 9px`) prejudica a leitura.

## 8. O que MANTER
- Um número herói grande no topo, com frase de status: o padrão está certo, só precisa da métrica certa.
- A fonte **Geist** com numerais limpos, e a formatação BRL correta.
- A **captura por texto livre** com preview antes de salvar, e o OCR por cupom: é o diferencial.
- O mês navegável no header, que é um modelo mental claro.
- Os estados vazios com ícone e instrução (`ChartEmpty`, "Sem parcelamentos").
- A barra de progresso de parcelas ("5/12 parcelas, 42%"), que se lê bem.
- O tema escuro com tokens espelhados (`body[data-theme='premium']`): a base de tokens existe e é extensível.
- As listas em card no mobile no lugar da tabela.

## 9. Os 10 problemas priorizados
1. **A tela inicial responde à pergunta errada** (Resumo, `SummaryDashboard.tsx`): mostra saldo do mês, e não Livre/Sobra/R$ por dia nem semáforo de ritmo. Sem isso não há urgência.
2. **Cor sem significado**: o verde é ao mesmo tempo marca e "bom", toda despesa é vermelha, "Pago" aparece em vermelho e R$ 0,00 em verde no estado vazio (`tokens.css`, `empty-desktop.png`). É preciso uma cor de marca neutra e reservar o verde para "no ritmo/pago".
3. **A captura não parece o diferencial**: fica escondida no topo, empurra o layout, não mostra o impacto na sobra e o feedback é um "Salvo" solto (`QuickCaptureBar.tsx`, `desk-captura-revisao.png`).
4. **Contraste falha AA** em texto terciário (2,56:1), ações (1,9:1), CTAs brancos sobre verde (3,3:1) e "Pendente" (1,9:1).
5. **Alvos de toque abaixo de 44 px** em todo o app: ações de 21 px, toggles de 28–34 px (`row-actions.css`, `responsive.css`).
6. **Ícones invisíveis no mobile** (Exportar e excluir cartão aparecem como círculos vazios, `responsive.css:66,474`).
7. **A navegação não é mobile-first**: abas 2×2 no topo, sem bottom nav, e a arquitetura (Resumo/Despesas/Cartões/Receitas) diverge da proposta (Hoje/Lançamentos/Compromissos/Cartões).
8. **Sem escala tipográfica nem disciplina de pesos**: 13 tamanhos e quase tudo em 800, então a hierarquia fica achatada. O CSS está fragmentado (`month-nav.css` com 727 linhas cuidando de cartões).
9. **Cartões sem fatura projetada**: cards coloridos sem valor, "Fatura Inter" duplicada e jargão (Abatimento/Restante) no Resumo. Faltam o valor projetado até o fechamento e a data.
10. **Foco de teclado invisível e microcopy descuidada**: `outline: none` sem substituto, acentos faltando, "Dezembro De", `alert()` nativo no export.
