---
id: LIFE-7
title: Redesenhar Hoje, Notas, Música e Kanban com o Hallmark
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T19:34:26Z'
field_updated_at:
  status: '2026-12-22T19:34:26.944Z'
  assignee: '2026-12-22T19:13:11.611Z'
  content: '2026-12-22T19:34:26.944Z'
labels:
  - pedido
  - design
milestone: m-1
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/package.json
  - apps/web/src/app/TopBar.vue
  - apps/web/src/modules/music/MusicPage.vue
  - apps/web/src/modules/notes/DiaryPanel.vue
  - apps/web/src/modules/notes/NotesPage.vue
  - apps/web/src/modules/notes/NotesPanel.vue
  - apps/web/src/modules/tasks/BoardColumnsPanel.vue
  - apps/web/src/modules/tasks/TaskDescription.vue
  - apps/web/src/modules/tasks/TasksPage.vue
  - apps/web/src/modules/today/ExpensesWidget.vue
  - apps/web/src/modules/today/HabitsWidget.vue
  - apps/web/src/modules/today/TodayPage.vue
  - apps/web/src/shared/ui/PageHeader.vue
  - apps/web/src/shared/ui/button.variants.ts
  - apps/web/src/shared/ui/field.variants.ts
  - apps/web/src/styles/main.css
  - apps/web/src/styles/tokens.css
  - apps/web/src/styles/tokens.test.ts
  - apps/web/vite.config.ts
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - pnpm-lock.yaml
  - apps/web/src/shared/ui/section.variants.ts
  - apps/web/e2e/shell.spec.ts
priority: medium
type: feature
ordinal: 7000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T19:13:11Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T19:30:12Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
  - at: '2026-12-22T19:31:07Z'
    from: Done
    status: In Progress
    unchecked: {ac: [3]}
  - at: '2026-12-22T19:34:26Z'
    from: In Progress
    status: Done
    checked: {ac: [3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido de aparência premium e exclusiva. O skill Hallmark já está disponível no Claude Code e deve ser executado de fato.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O Hallmark foi executado e isso está registrado em um ADR
- [x] #2 As quatro telas usam hierarquia, espaçamento e ícones com rótulo definidos no ADR
- [x] #3 Temas claro e escuro passam no teste de contraste WCAG AA
- [x] #4 Capturas em 1280x800 e 412x763 foram revisadas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Hallmark executado (redesign completo, ADR-091). Hoje, Notas, Música e Kanban seguem a folha pautada, com fonte de títulos própria, ícones com rótulo e contraste AA nos dois temas. Verificado: lint, formatação, tipos, unitários (123, 144 e 396), regras 129, build, E2E 259 passaram e 1 pulado, com axe nas quatro telas em claro e escuro, e capturas revisadas em 1280x800 e 412x763. Datas em DD/MM/AAAA viraram a LIFE-77.
<!-- SECTION:FINAL_SUMMARY:END -->
