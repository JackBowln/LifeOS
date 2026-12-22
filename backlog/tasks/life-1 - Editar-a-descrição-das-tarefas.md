---
id: LIFE-1
title: Editar a descrição das tarefas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:52:08Z'
field_updated_at:
  status: '2026-12-22T16:52:08.471Z'
  assignee: '2026-12-22T16:48:48.617Z'
  content: '2026-12-22T16:52:08.471Z'
labels:
  - pedido
  - kanban
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/tasks/TasksPage.vue
modified_files:
  - apps/web/src/modules/tasks/TaskDescription.vue
  - apps/web/src/modules/tasks/TasksPage.vue
  - packages/contracts/src/work.ts
  - packages/contracts/src/work.test.ts
  - tests/rules/work.test.ts
  - apps/web/e2e/work.spec.ts
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: feature
ordinal: 1000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T16:48:48Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T16:52:08Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O contrato já tem description, mas TasksPage.vue grava sempre vazio e não oferece campo para editar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O formulário de criação e o detalhe permitem editar a descrição, com contagem de caracteres
- [x] #2 O cartão mostra uma linha truncada da descrição
- [x] #3 Teste de regras e E2E em desktop e celular cobrem criar e editar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Descrição editável na criação, no cartão do Kanban e na lista, com contagem até 5000 e uma linha truncada. searchKeyOf passa a cortar em 5000 caracteres, o limite das regras; antes, título e descrição longos seriam recusados ao salvar. Verificado: pnpm check (regras 126, contratos 144, web 348, funções 107) e E2E completo em desktop e celular (203 passaram, 1 pulado). Limite: texto não salvo se perde ao mover o cartão de coluna ou trocar de visão.
<!-- SECTION:FINAL_SUMMARY:END -->
