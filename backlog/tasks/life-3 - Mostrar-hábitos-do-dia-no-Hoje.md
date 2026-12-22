---
id: LIFE-3
title: Mostrar hábitos do dia no Hoje
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T17:41:22Z'
field_updated_at:
  status: '2026-12-22T17:41:22.993Z'
  assignee: '2026-12-22T17:32:12.616Z'
  content: '2026-12-22T17:41:22.993Z'
labels:
  - hoje
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/today/TodayPage.vue
  - firestore.rules
  - packages/contracts/src/preferences.ts
modified_files:
  - apps/web/src/modules/today/HabitsWidget.vue
  - apps/web/src/modules/today/TodayPage.vue
  - apps/web/src/core/habits
  - apps/web/src/core/preferences/preferences.store.ts
  - apps/web/src/core/auth/auth.store.ts
  - packages/contracts/src/preferences.ts
  - firestore.rules
  - tests/rules/spaces.test.ts
  - apps/web/e2e/habitos.spec.ts
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: feature
ordinal: 3000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T17:32:12Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T17:41:22Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os dados já existem no módulo Hábitos (ADR-045). Falta o widget. As regras aceitam no máximo 7 blocos em todayLayout e os 7 já existem: subir o limite para 9 (hábitos e despesas) e publicar as regras antes do hosting, com autorização do dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O widget mostra os hábitos do dia e permite fazer o check-in
- [x] #2 O widget pode ser ocultado e reordenado como os demais
- [x] #3 Testes de regras cobrem 9 blocos no Hoje
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Bloco Hábitos de hoje com check-in, valor e desfazer; pode ser ocultado, movido e alargado. Lê só os check-ins do dia (ADR-086). Regras aceitam 9 blocos, NÃO publicadas: publicar antes do hosting (LIFE-58), senão o site novo não salva preferências na conta. Corrigido também: mudanças de preferência feitas enquanto a conta carregava se perdiam. Verificado: etapas do pnpm check (regras 126, contratos 144, web 365, funções 107), E2E completo em desktop e celular (231 passaram, 1 pulado) e 40 repetições do teste novo.
<!-- SECTION:FINAL_SUMMARY:END -->
