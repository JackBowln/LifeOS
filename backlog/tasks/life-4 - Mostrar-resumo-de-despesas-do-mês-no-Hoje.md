---
id: LIFE-4
title: Mostrar resumo de despesas do mês no Hoje
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:20Z'
field_updated_at:
  content: '2026-12-22T16:33:20.342Z'
labels:
  - hoje
  - financas
milestone: m-0
dependencies:
  - LIFE-3
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/today/TodayPage.vue
priority: high
type: feature
ordinal: 4000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os dados já existem em Finanças (ADR-054). Falta o widget.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O widget mostra o resumo do mês
- [ ] #2 Em espaço compartilhado, os valores ficam mascarados até o usuário pedir para mostrar
- [ ] #3 O widget pode ser ocultado e reordenado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
