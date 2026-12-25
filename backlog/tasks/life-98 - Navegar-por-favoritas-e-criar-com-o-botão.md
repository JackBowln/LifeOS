---
id: LIFE-98
title: Navegar por favoritas e criar com o botão +
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:14Z'
updated_date: '2026-12-25T12:00:14Z'
field_updated_at:
  status: '2026-12-25T12:00:14.032Z'
  assignee: '2026-12-25T11:37:59.507Z'
  content: '2026-12-25T12:00:14.032Z'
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
  - at: '2026-12-25T11:37:59Z'
    from: To Do
    status: In Progress
  - at: '2026-12-25T12:00:14Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A pessoa escolhe quais telas ficam a um toque. No celular, a barra tem três favoritas, o botão + e Mais. No computador, as favoritas abrem o menu lateral e o + fica na barra de cima.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 No celular, a barra inferior mostra as três primeiras favoritas, o botão + no centro e Mais, com rótulos inteiros em 360 px
- [x] #2 No computador, as favoritas aparecem no topo do menu lateral, na ordem escolhida, e não se repetem no grupo de origem
- [x] #3 Dá para adicionar, remover e reordenar favoritas em Configurações e em Mais, também só com teclado
- [x] #4 A escolha continua depois de recarregar; um valor inválido volta ao padrão sem quebrar a tela
- [x] #5 O + abre um menu com Tarefa, Nota, Captura, Lançamento, Compra, Música e Cadastrar por foto, e cada opção leva direto ao campo de criação
- [x] #6 Quem é leitor do espaço ativo não vê no + as opções que gravam nesse espaço
- [x] #7 Módulos marcados como em breve não podem ser favoritas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Favoritas no aparelho (até 8), editadas em Configurações e em Mais; barra do celular com três favoritas, + e Mais; favoritas no topo do menu lateral; + e busca usam a mesma lista de criação, com foco direto no campo. Corrigida a trava de rolagem que tirava a barra do topo e o menu lateral do lugar com um diálogo aberto. ADR-133. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
