# Arquitetura

## Visão geral

- App React de uma página. Os dados ficam no navegador (IndexedDB via Dexie) e passam
  sempre pelo contrato `FinanceRepository`, para o backend entrar sem mexer nas telas.
- **O mês é derivado, não armazenado.** A visão do mês sai de fixas, gastos, parcelas,
  receitas e ajustes do mês (`monthOverrides`); nunca é gravada.
- Idioma: só pt-BR. Cada módulo tem `i18n/pt-BR.ts` e um `t` criado com `createT`.

## Pastas

```text
src/
  app/        casco: App, rotas por hash (navigation.ts), navegação, menu de backup, erros
  features/   uma pasta por tela; cada uma expõe sua API em index.ts
    today/        Hoje: quanto ainda dá para gastar, ritmo, faturas, próximos vencimentos
    expenses/     Lançamentos (gastos do dia a dia) e as fixas de Contas
    revenues/     receitas de Contas
    installments/ parcelas de Contas
    commitments/  tela Contas (recebe as listas das features acima pelo App)
    cards/        Cartões: ciclo, fatura e pagamento
    capture/      Anotar gasto: components/ e engine/ (parser, OCR, executor)
  shared/     usado por mais de uma feature
    domain/       tipos, constantes, normalizadores e funções puras de alteração (reducers/)
    selectors/    cálculos: buildMonth, monthMargin (margem e ritmo), cardCycle (fatura)
    state/        store (useSyncExternalStore), ações e fila de gravação
    persistence/  contrato, Dexie, memória (testes) e backup
    ui/           componentes comuns (modais, listas, formulários, toasts)
    lib/          datas, ids, formatação, i18n, cores dos bancos
```

## Regras

- Uma feature não importa outra; o que for de duas ou mais vai para `shared/`.
- `shared/` não importa de `features/` nem de `app/`.
- Tela só renderiza e trata eventos. Cálculo fica em `selectors/` ou `domain/`.
- `domain/` é puro (sem React). `dexie` só é importado em `shared/persistence/dexie/`
  (regra de lint).
- Cores só em `styles/theme/tokens.css` (o teste `noHardcodedColors` falha fora dele,
  exceto as cores dos bancos em `shared/lib/bankColors.ts`).
- Datas de dia e mês são texto local (`YYYY-MM-DD`, `YYYY-MM`) e vêm de `shared/lib/dates.ts`.
  Só `updatedAt`/`deletedAt` têm hora.
- Sem `as any`, `@ts-ignore` ou `test.skip`. Mudança de regra exige teste.
- Testes ficam ao lado do arquivo testado (`foo.ts` → `foo.test.ts`).

## Fluxo de dados

1. `StoreProvider` cria o store com o repositório e a fila de gravação e chama `hydrate()`.
2. Cada tela lê só a fatia que usa, com seletores memoizados.
3. Uma ação aplica uma função pura, troca o estado em memória na hora e agenda a gravação
   só do que mudou (`writeQueue`: espera 250 ms, junta por `entidade:id`, tenta de novo
   a cada 5 s se falhar e guarda um diário no `localStorage` caso a página feche antes).

## Dados

Seis entidades com id em texto, `updatedAt` e exclusão lógica (`deletedAt`):
`fixedExpenses`, `variableExpenses`, `installments`, `revenues`, `monthOverrides` e `cards`,
mais `settings` e `meta`. Tipos em `src/shared/domain/types.ts`; persistência em
[src/shared/persistence/README.md](src/shared/persistence/README.md).

- Cartão é sempre referenciado pelo id (`card`, e `itemId` nos ajustes de fatura).
  `'outro'` quer dizer "cartão não informado".
- Encerrar fixa ou receita grava `endMonth`; encerrar parcela grava `closedAt`.
- Ajustes do mês (`monthOverrides`) guardam exceções: valor do mês, pago/recebido,
  valor e pagamento de fatura.

## Backend (em construção)

O plano e as regras fixas (segurança, velocidade, erros e contrato) estão no documento
de revisão do projeto. Resumo: API própria em Node + TypeScript com Postgres, numa pasta
`server/` deste repositório, usando os mesmos tipos de `src/shared/domain`.
