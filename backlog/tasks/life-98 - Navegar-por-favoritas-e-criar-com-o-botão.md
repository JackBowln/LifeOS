---
id: LIFE-98
title: Navegar por favoritas e criar com o botão +
status: To Do
assignee: []
created_date: '2026-12-24T12:56:14Z'
labels:
  - pedido
  - design
milestone: m-0
dependencies:
  - LIFE-96
  - LIFE-97
priority: high
type: feature
ordinal: 98000
workflow_history:
  - at: '2026-12-24T12:56:14Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A pessoa escolhe quais telas ficam a um toque. No celular, a barra tem três favoritas, o botão + e Mais. No computador, as favoritas abrem o menu lateral e o + fica na barra de cima.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 No celular, a barra inferior mostra as três primeiras favoritas, o botão + no centro e Mais, com rótulos inteiros em 360 px
- [ ] #2 No computador, as favoritas aparecem no topo do menu lateral, na ordem escolhida, e não se repetem no grupo de origem
- [ ] #3 Dá para adicionar, remover e reordenar favoritas em Configurações e em Mais, também só com teclado
- [ ] #4 A escolha continua depois de recarregar; um valor inválido volta ao padrão sem quebrar a tela
- [ ] #5 O + abre um menu com Tarefa, Nota, Captura, Lançamento, Compra, Música e Cadastrar por foto, e cada opção leva direto ao campo de criação
- [ ] #6 Quem é leitor do espaço ativo não vê no + as opções que gravam nesse espaço
- [ ] #7 Módulos marcados como em breve não podem ser favoritas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
