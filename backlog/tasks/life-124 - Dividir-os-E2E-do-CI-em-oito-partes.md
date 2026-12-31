---
id: LIFE-124
title: Dividir os E2E do CI em oito partes
status: In Progress
assignee: []
created_date: '2026-12-31T16:41:15Z'
labels:
  - qualidade
milestone: m-1
dependencies:
  - LIFE-91
priority: medium
type: chore
ordinal: 124000
workflow_history:
  - at: '2026-12-31T16:41:15Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono em 2026-12-31. Com quatro partes, três levaram de 22 a 24 minutos no CI, e o limite é 25. Uma já foi cancelada por tempo sem nenhum teste falhar, o que atrasou uma publicação.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Os E2E rodam no CI em oito partes, com os mesmos testes e navegadores de antes, sem repetir nem perder nenhum
- [ ] #2 No CI da main, todas as partes passam e cada uma termina em menos de 18 minutos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
