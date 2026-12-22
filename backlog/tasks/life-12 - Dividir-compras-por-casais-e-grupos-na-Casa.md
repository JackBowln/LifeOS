---
id: LIFE-12
title: Dividir compras por casais e grupos na Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:27:40Z'
labels:
  - pedido
  - casa
dependencies: []
references:
  - docs/CASA_PARIDADE.md
  - packages/contracts/src/casa.ts
priority: high
type: feature
ordinal: 13000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O incremento 1 (ADR-084) divide só entre pessoas.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 É possível cadastrar casais e grupos personalizados
- [ ] #2 Uma compra pode ser dividida por casal ou grupo
- [ ] #3 A soma das cotas é exata em centavos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
