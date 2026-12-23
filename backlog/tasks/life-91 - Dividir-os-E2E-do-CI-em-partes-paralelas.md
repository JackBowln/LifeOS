---
id: LIFE-91
title: Dividir os E2E do CI em partes paralelas
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-23T15:27:35Z'
updated_date: '2026-12-23T15:27:51Z'
field_updated_at:
  labels: '2026-12-23T15:27:51.216Z'
labels:
  - qualidade
milestone: m-1
dependencies: []
priority: medium
type: chore
ordinal: 91000
workflow_history:
  - at: '2026-12-23T15:27:35Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono em 2026-12-23. O CI da LIFE-31 foi cancelado ao passar de 40 minutos: os E2E levaram 36 e meio e o ensaio de backup foi cortado. Nenhum teste falhou.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Os E2E rodam no CI em partes paralelas, com os mesmos testes e navegadores de antes
- [ ] #2 O CI da main termina com sucesso em menos de 25 minutos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
