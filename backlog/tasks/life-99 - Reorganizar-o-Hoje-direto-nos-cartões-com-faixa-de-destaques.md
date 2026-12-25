---
id: LIFE-99
title: Reorganizar o Hoje direto nos cartões, com faixa de destaques
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:14Z'
updated_date: '2026-12-25T15:33:09Z'
field_updated_at:
  status: '2026-12-25T15:33:09.664Z'
  assignee: '2026-12-25T15:10:37.726Z'
  content: '2026-12-25T15:33:09.664Z'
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
  - at: '2026-12-25T15:10:37Z'
    from: To Do
    status: In Progress
  - at: '2026-12-25T15:33:09Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O botão Editar deixa arrastar, esconder, alargar e adicionar cartões do Hoje no próprio lugar, como na tela de início do iPhone. As tarefas atrasadas e de hoje viram uma faixa que desliza, com concluir em um toque.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Editar liga o modo de organização; Concluído salva, e Cancelar volta à disposição anterior
- [x] #2 No modo de organização dá para arrastar cartões com mouse e toque, e mover, esconder e alargar cada um por botões, só com teclado
- [x] #3 Adicionar cartões lista só os que estão escondidos, com nome e descrição
- [x] #4 A disposição continua salva na conta, e as que já existem abrem iguais
- [x] #5 A faixa de destaques mostra até 5 tarefas atrasadas ou de hoje, desliza com o dedo e tem botões anterior e próximo no computador
- [x] #6 Concluir uma tarefa pela faixa a retira e oferece Desfazer
- [x] #7 Sem nada atrasado nem para hoje, a faixa dá lugar a uma frase curta
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O Hoje é organizado nos próprios cartões (arrastar pela alça ou botões), com rascunho salvo só em Concluído, e tem uma faixa com até 5 tarefas atrasadas ou de hoje, com concluir e Desfazer. ADR-134. Verificado com lint, tipos, unitários, regras, build e E2E em desktop e celular; os testes do Hoje também em Firefox e WebKit. Não verificado em aparelho real. Só o site muda; não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
