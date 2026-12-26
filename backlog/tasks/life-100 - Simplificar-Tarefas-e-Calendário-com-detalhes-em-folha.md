---
id: LIFE-100
title: Simplificar Tarefas e Calendário com detalhes em folha
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:15Z'
updated_date: '2026-12-25T22:18:14Z'
field_updated_at:
  status: '2026-12-25T22:18:14.930Z'
  assignee: '2026-12-25T21:43:05.581Z'
  content: '2026-12-25T22:18:14.930Z'
labels:
  - pedido
  - tarefas
milestone: m-1
dependencies:
  - LIFE-96
  - LIFE-97
  - LIFE-98
priority: medium
type: enhancement
ordinal: 100000
workflow_history:
  - at: '2026-12-24T12:56:15Z'
    status: To Do
  - at: '2026-12-25T21:43:05Z'
    from: To Do
    status: In Progress
  - at: '2026-12-25T22:18:14Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O cartão da tarefa mostra só o essencial, e tocar nele abre uma folha com todos os detalhes. Criar tarefa também abre em folha, em Tarefas e no Calendário.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O cartão do quadro mostra título, projeto, prazo, prioridade, etiquetas e progresso, sem campos nem seções para abrir
- [x] #2 Tocar no cartão ou na linha abre a folha da tarefa, com tudo o que o cartão permite fazer hoje
- [x] #3 Concluir e mover de coluna continuam possíveis sem abrir a folha, e arrastar funciona como antes
- [x] #4 Nova tarefa abre em folha, com título e prazo à vista e o restante em Mais opções
- [x] #5 No celular, o quadro mostra uma coluna por vez, com um seletor de colunas que informa quantas tarefas há em cada uma
- [x] #6 No Calendário, tocar em um dia mostra as tarefas dele e cria uma tarefa já com aquele prazo
- [x] #7 Se outra pessoa mudar a tarefa com a folha aberta, o que foi digitado não se perde e a folha avisa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O cartão mostra só o essencial e o título abre uma folha com todos os detalhes, que grava campo a campo e avisa se a tarefa mudou em outro lugar. Nova tarefa também abre em folha. No celular, o quadro mostra uma coluna por vez. No Calendário, o dia mostra as tarefas dele e cria outra com aquele prazo. ADR-135. Verificado com lint, tipos, unitários, regras, build e E2E em desktop e celular; Tarefas, Calendário e busca também em Firefox e WebKit. Não verificado em aparelho real. Só o site muda; não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
