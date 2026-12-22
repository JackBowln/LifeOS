---
id: LIFE-22
title: Remover a repetição de Espaço ativo no Hoje
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-22T18:07:49Z'
field_updated_at:
  status: '2026-12-22T18:07:49.940Z'
  assignee: '2026-12-22T18:05:29.555Z'
  content: '2026-12-22T18:07:49.940Z'
labels:
  - hoje
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/src/modules/today/TodayPage.vue
  - apps/web/e2e/shell.spec.ts
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: feature
ordinal: 25000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-22T18:05:29Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T18:07:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O nome aparece na barra lateral e no topo da página.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O espaço ativo aparece uma única vez no desktop
- [x] #2 No celular o espaço ativo continua identificável
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A linha Espaço ativo do Hoje só aparece quando o seletor da barra lateral não está na tela: no celular ou com a barra recolhida. Verificado: etapas do pnpm check e E2E completo em desktop e celular (243 passaram, 1 pulado).
<!-- SECTION:FINAL_SUMMARY:END -->
