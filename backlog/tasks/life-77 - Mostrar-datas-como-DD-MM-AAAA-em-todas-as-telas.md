---
id: LIFE-77
title: Mostrar datas como DD/MM/AAAA em todas as telas
status: To Do
assignee: []
created_date: '2026-12-22T19:30:12Z'
labels:
  - design
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 77000
workflow_history:
  - at: '2026-12-22T19:30:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Achado na LIFE-7: prazos no Kanban e na lista, Projetos, Diário e Casa mostram a data crua (AAAA-MM-DD). O teste do Kanban fixa esse texto e precisa mudar junto.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Tarefas, Projetos, Diário e Casa mostram a data como DD/MM/AAAA
- [ ] #2 A data não muda de dia por causa do fuso
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
