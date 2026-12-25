---
id: LIFE-100
title: Simplificar Tarefas e Calendário com detalhes em folha
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:15Z'
updated_date: '2026-12-25T21:43:05Z'
field_updated_at:
  status: '2026-12-25T21:43:05.581Z'
  assignee: '2026-12-25T21:43:05.581Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O cartão da tarefa mostra só o essencial, e tocar nele abre uma folha com todos os detalhes. Criar tarefa também abre em folha, em Tarefas e no Calendário.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O cartão do quadro mostra título, projeto, prazo, prioridade, etiquetas e progresso, sem campos nem seções para abrir
- [ ] #2 Tocar no cartão ou na linha abre a folha da tarefa, com tudo o que o cartão permite fazer hoje
- [ ] #3 Concluir e mover de coluna continuam possíveis sem abrir a folha, e arrastar funciona como antes
- [ ] #4 Nova tarefa abre em folha, com título e prazo à vista e o restante em Mais opções
- [ ] #5 No celular, o quadro mostra uma coluna por vez, com um seletor de colunas que informa quantas tarefas há em cada uma
- [ ] #6 No Calendário, tocar em um dia mostra as tarefas dele e cria uma tarefa já com aquele prazo
- [ ] #7 Se outra pessoa mudar a tarefa com a folha aberta, o que foi digitado não se perde e a folha avisa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
