---
id: LIFE-15
title: Adicionar acordos da casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T22:41:42Z'
field_updated_at:
  status: '2026-12-22T22:41:42.533Z'
  assignee: '2026-12-22T22:28:44.984Z'
  content: '2026-12-22T22:41:42.533Z'
labels:
  - pedido
  - casa
milestone: m-2
dependencies: []
references:
  - docs/CASA_PARIDADE.md
priority: low
type: feature
ordinal: 17000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T22:28:44Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T22:41:42Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Regras e combinados existentes no House Management.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível criar, editar e arquivar acordos com data
- [x] #2 Só participantes veem o acordo
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Aba Acordos da casa: criar, editar, arquivar e reativar, com data, participantes e versões anteriores. Só os participantes leem, garantido pelas regras; nem o dono do espaço vê os outros. ADR-102. Não publicado. Leitores veem sem botões; o resto da Casa ainda mostra botões a leitores (LIFE-85).
<!-- SECTION:FINAL_SUMMARY:END -->
