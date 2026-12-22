---
id: LIFE-80
title: Completar os dados dos produtos do estoque
status: To Do
assignee: []
created_date: '2026-12-22T21:33:35Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-14
priority: low
ordinal: 80000
workflow_history:
  - at: '2026-12-22T21:33:36Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dados do House Management que ficaram fora da LIFE-14: validade, categoria, marca e a quem pertence cada produto.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Produto aceita validade, categoria, marca e dono opcionais
- [ ] #2 O estoque avisa o que está perto de vencer
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
