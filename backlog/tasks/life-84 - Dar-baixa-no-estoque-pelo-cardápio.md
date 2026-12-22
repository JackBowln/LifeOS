---
id: LIFE-84
title: Dar baixa no estoque pelo cardápio
status: To Do
assignee: []
created_date: '2026-12-22T22:25:43Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-63
priority: low
type: feature
ordinal: 84000
workflow_history:
  - at: '2026-12-22T22:25:43Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Previsto na ADR-097 e fora dos critérios da LIFE-63.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Um prato feito desconta os ingredientes do estoque só após revisão
- [ ] #2 O mesmo dia não desconta duas vezes
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
