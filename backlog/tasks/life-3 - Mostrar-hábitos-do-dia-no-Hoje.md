---
id: LIFE-3
title: Mostrar hábitos do dia no Hoje
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:20Z'
field_updated_at:
  content: '2026-12-22T16:33:20.204Z'
labels:
  - hoje
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/today/TodayPage.vue
  - firestore.rules
  - packages/contracts/src/preferences.ts
priority: high
type: feature
ordinal: 3000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os dados já existem no módulo Hábitos (ADR-045). Falta o widget. As regras aceitam no máximo 7 blocos em todayLayout e os 7 já existem: subir o limite para 9 (hábitos e despesas) e publicar as regras antes do hosting, com autorização do dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O widget mostra os hábitos do dia e permite fazer o check-in
- [ ] #2 O widget pode ser ocultado e reordenado como os demais
- [ ] #3 Testes de regras cobrem 9 blocos no Hoje
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
