---
id: LIFE-99
title: Reorganizar o Hoje direto nos cartões, com faixa de destaques
status: To Do
assignee: []
created_date: '2026-12-24T12:56:14Z'
labels:
  - pedido
  - hoje
milestone: m-1
dependencies:
  - LIFE-96
  - LIFE-97
priority: medium
type: enhancement
ordinal: 99000
workflow_history:
  - at: '2026-12-24T12:56:15Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O botão Editar deixa arrastar, esconder, alargar e adicionar cartões do Hoje no próprio lugar, como na tela de início do iPhone. As tarefas atrasadas e de hoje viram uma faixa que desliza, com concluir em um toque.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Editar liga o modo de organização; Concluído salva, e Cancelar volta à disposição anterior
- [ ] #2 No modo de organização dá para arrastar cartões com mouse e toque, e mover, esconder e alargar cada um por botões, só com teclado
- [ ] #3 Adicionar cartões lista só os que estão escondidos, com nome e descrição
- [ ] #4 A disposição continua salva na conta, e as que já existem abrem iguais
- [ ] #5 A faixa de destaques mostra até 5 tarefas atrasadas ou de hoje, desliza com o dedo e tem botões anterior e próximo no computador
- [ ] #6 Concluir uma tarefa pela faixa a retira e oferece Desfazer
- [ ] #7 Sem nada atrasado nem para hoje, a faixa dá lugar a uma frase curta
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
