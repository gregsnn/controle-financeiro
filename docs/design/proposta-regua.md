# Proposta de design: Régua

Protótipo: `/tmp/design/prototipo/index.html` · captura: `/tmp/design/prototipo-preview.png`

## Conceito

**Régua.** O mês é uma régua de 31 dias: uma barra mostra quanto das variáveis já foi gasto sobre o Livre, e uma agulha marca hoje, que é onde o gasto deveria estar. Se a barra não chegou na agulha, o mês está no ritmo. Esse único desenho responde "tenho margem ou já passei?" e reaparece na tela Hoje, no feedback da captura e na marca. O resto fica quieto: marca em azul-tinta, superfícies neutras, e verde, amarelo e vermelho só quando falam do ritmo ou de um pagamento. Nubank serviu de referência de clareza; não há roxo nem layout copiado.

## Tokens

Contraste medido no próprio protótipo (tema claro; no escuro todos ficam acima de 4,4:1).

| Token | Claro | Escuro | Uso | Contraste (claro) |
|---|---|---|---|---|
| `canvas` / `surface` | #ECEEF3 / #FFFFFF | #0E111D / #171B2B | fundo, cartões | — |
| `ink` | #151A2D | #EEF0F8 | texto principal | 17,2:1 |
| `ink-2` | #454C63 | #BCC2D6 | texto de apoio | 8,5:1 (7,3 no canvas) |
| `ink-3` | #5E6680 | #9CA4BC | texto mais claro permitido | 5,7:1 (4,9 no canvas) |
| `brand` | #24316E | #B3BFF8 | botão principal, aba ativa, links | 12,1:1 |
| `ok` / `ok-bg` | #0D683C / #DCF0E4 | #7BDCA5 / #11301F | no ritmo, pago, recebido | 5,8:1 |
| `warn` / `warn-bg` | #744E00 / #FAEAC0 | #F2C660 / #33280C | apertando, "confira" | 6,2:1 |
| `over` / `over-bg` | #A82117 / #FADEDA | #FFA196 / #3B1714 | estourou, excluir | 5,7:1 |
| `*-fill` | #1B8A53, #A66C00, #C9372B | #3FAE74, #D69A1E, #E5584B | barra da régua | ≥ 3,7:1 (gráfico) |

- **Tipografia:** Geist (mantida), numerais tabulares. Seis tamanhos: 12, 14, 16, 20, 28, 48. Três pesos: 400, 500, 600. Sem caixa-alta em rótulos.
- **Espaçamento:** 4, 8, 12, 16, 24, 32, 48.
- **Raios:** 6 (chips), 12 (botões, campos), 20 (cartões, sheets); pílula só no indicador da aba ativa.
- **Sombras:** duas. `shadow-1` (1 px, controle selecionado) e `shadow-2` (sheet). Cartões usam borda, não sombra.
- **Toque e foco:** mínimo de 44 px; foco com contorno de 3 px na cor da marca, afastado 2 px.

## Componentes principais

- **Herói de ritmo:** chip de estado (ícone + texto), número de 48 px, frase com R$ por dia e a régua. O fundo assume a cor do estado; o texto continua em `ink`.
- **Régua:** barra + 31 marcas + agulha "hoje, 14" + leitura em texto ("R$ 297,05 abaixo").
- **Conta aberta:** Receitas − Fixas − Parcelas − Variáveis = Sobra, em cinco linhas.
- **Linha de lista:** título, apoio, valor em `ink` (despesa normal não é vermelha) e ação de 44 px.
- **Status de pagamento:** "Pago" em verde com check, ou botão "Marcar como pago". Substitui os dois toggles atuais.
- **Cartão de fatura:** valor projetado, barra lançado/projetado, datas de fechamento e vencimento.
- **Sheet de captura:** campo livre, campos interpretados, impacto depois de salvar.

## Navegação

Celular: barra inferior com Hoje, Lançamentos, Compromissos e Cartões. Acima dela, sempre visível, a barra "Anotar gasto" com o botão de foto; um toque abre o sheet com o teclado. O mês fica no topo com setas de 44 px. Desktop (1280): menu lateral com o mês e um resumo do ritmo, captura no topo (Ctrl K) e conteúdo em lista + painel de detalhe.

## Microcopy

| Situação | Texto |
|---|---|
| No ritmo | "No ritmo" · "Você pode gastar R$ 183,89 por dia até o dia 31." |
| Apertando | "Apertando" · "Você pode gastar R$ 126,67 por dia até o dia 31. O plano era R$ 177,23 por dia." |
| Estourou | "Estourou" · "Você passou R$ 312,50 do que podia. Gaste só com o essencial." |
| Sem receita | "Falta saber quanto entra em dezembro" · botão "Adicionar receita" |
| Régua | "Gastou R$ 2.184,20. O esperado até hoje era R$ 2.481,25: R$ 297,05 abaixo." |
| Captura, campo | "Anotar gasto" · exemplo "mercado 230 nubank" |
| Captura, conferência | "Entendi assim. Toque em um campo para corrigir." · campo duvidoso: "Confira" + motivo ("Deduzi pelo nome") |
| Captura, salvo | "Salvo: Mercado, R$ 230,00 em 3x no Nubank" · "Sobram R$ 3.233,33 no mês · R$ 179,63/dia" · "Desfazer" / "Anotar outro" |
| Captura, piorou | "Seu mês passou de No ritmo para Apertando. Você está R$ 98,75 acima do esperado para hoje." |
| Captura, não entendi | "Não achei o valor. Escreva algo como 'mercado 230'." |
| Foto ilegível | "Não consegui ler o cupom. Tente de novo com mais luz ou digite o valor." |
| Cartão sem fechamento | "Falta o dia de fechamento. Sem ele não dá para projetar esta fatura." · "Informar fechamento" |
| Sem vencimentos | "Nada vence até o dia 31." |
| Sem lançamentos | "Nenhum gasto em dezembro ainda. Anote o primeiro na barra abaixo." |
| Excluir | "Excluir Uber, R$ 27,90?" · "Excluir" / "Manter" · depois: "Excluído. Desfazer" |
| Falha ao salvar | "Não salvou. O texto continua aqui; tente de novo." |

## O que muda, pelos 10 problemas da crítica

1. **Pergunta errada:** Hoje mostra Sobra, R$ por dia e semáforo, com a conta aberta logo abaixo. Sem gráfico acima da dobra.
2. **Cor sem significado:** marca azul-tinta; verde só "no ritmo/pago", amarelo atenção, vermelho estouro. Estado sem receita é neutro. Despesas comuns em `ink`.
3. **Captura escondida:** barra fixa acima da navegação, sheet em vez de empurrar a página, campos interpretados (cartão e 3x incluídos) e impacto após salvar.
4. **Contraste:** todo texto ≥ 4,9:1; o tom mais claro (`ink-3`) é o piso.
5. **Toque:** todos os controles com 44 px ou mais, inclusive Editar/Excluir e setas do mês.
6. **Ícones invisíveis:** ícones em traço com `currentColor` e rótulo acessível; ações destrutivas têm texto.
7. **Navegação:** quatro destinos na barra inferior, na arquitetura aprovada.
8. **Tipografia:** de 13 tamanhos para 6, pesos até 600, tokens de escala, raio e espaço.
9. **Cartões:** fatura projetada por cartão com fechamento e vencimento; pede o fechamento quando falta. Sem "Abatimento/Restante".
10. **Foco e copy:** foco de 3 px em tudo, acentos corretos, "dezembro de 2026", confirmações na própria interface no lugar de `alert()`.

## Pontos a confirmar

- A projeção da fatura no protótipo soma o já lançado a uma estimativa "no mesmo ritmo" até o fechamento; a regra exata é decisão de produto.
- Na captura parcelada, assumi que a 1ª parcela entra no mês corrente, e por isso esse campo aparece como "Confira".
- "R$ por dia" divide a Sobra pelos dias restantes contando hoje (18 no dia 14).
