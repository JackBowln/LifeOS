---
id: LIFE-4
title: Mostrar resumo de despesas do mês no Hoje
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T17:50:08Z'
field_updated_at:
  status: '2026-12-22T17:50:08.152Z'
  assignee: '2026-12-22T17:46:05.913Z'
  content: '2026-12-22T17:50:08.152Z'
labels:
  - hoje
  - financas
milestone: m-0
dependencies:
  - LIFE-3
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/today/TodayPage.vue
modified_files:
  - apps/web/src/modules/today/ExpensesWidget.vue
  - apps/web/src/modules/today/TodayPage.vue
  - apps/web/src/core/finance
  - apps/web/src/core/organization/organization.repo.ts
  - apps/web/src/modules/finance/FinancePage.vue
  - packages/contracts/src/preferences.ts
  - apps/web/e2e/financas.spec.ts
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: feature
ordinal: 4000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T17:46:05Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T17:50:08Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os dados já existem em Finanças (ADR-054). Falta o widget.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O widget mostra o resumo do mês
- [x] #2 Em espaço compartilhado, os valores ficam mascarados até o usuário pedir para mostrar
- [x] #3 O widget pode ser ocultado e reordenado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Bloco Despesas do mês no Hoje: total e três maiores categorias, só com os lançamentos do mês (ADR-087). Em espaço compartilhado, valores ocultos até Mostrar valores; trocar de espaço, sair ou recarregar oculta de novo. Pode ser ocultado, movido e alargado. Sem outra mudança nas regras além da LIFE-3, ainda não publicada. Verificado: etapas do pnpm check (regras 126, contratos 144, web 367, funções 107), E2E completo em desktop e celular (233 passaram, 1 pulado) e 16 execuções do teste novo.
<!-- SECTION:FINAL_SUMMARY:END -->
