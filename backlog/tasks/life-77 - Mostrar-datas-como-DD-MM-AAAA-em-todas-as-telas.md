---
id: LIFE-77
title: Mostrar datas como DD/MM/AAAA em todas as telas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T19:30:12Z'
updated_date: '2027-01-02T04:12:11Z'
field_updated_at:
  status: '2027-01-02T04:12:11.179Z'
  assignee: '2027-01-02T04:03:08.417Z'
  content: '2027-01-02T04:12:11.179Z'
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
  - at: '2027-01-02T04:03:08Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:12:11Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Achado na LIFE-7: prazos no Kanban e na lista, Projetos, Diário e Casa mostram a data crua (AAAA-MM-DD). O teste do Kanban fixa esse texto e precisa mudar junto.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Tarefas, Projetos, Diário e Casa mostram a data como DD/MM/AAAA
- [x] #2 A data não muda de dia por causa do fuso
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Tarefas, Projetos, Diário, Casa, Documentos, Coleções e avisos mostram DD/MM/AAAA pela mesma função, que substitui as nove cópias anteriores e não passa por fuso. E2E com o navegador em Los Angeles confirma que o dia não muda. Formatos curtos (DD/MM) e por extenso ficaram como estavam. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
