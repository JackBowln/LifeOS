---
id: LIFE-1
title: Editar a descrição das tarefas
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
labels:
  - pedido
  - kanban
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/tasks/TasksPage.vue
priority: high
type: feature
ordinal: 1000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O contrato já tem description, mas TasksPage.vue grava sempre vazio e não oferece campo para editar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O formulário de criação e o detalhe permitem editar a descrição, com contagem de caracteres
- [ ] #2 O cartão mostra uma linha truncada da descrição
- [ ] #3 Teste de regras e E2E em desktop e celular cobrem criar e editar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
