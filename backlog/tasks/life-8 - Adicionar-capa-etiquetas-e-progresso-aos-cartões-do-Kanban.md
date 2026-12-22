---
id: LIFE-8
title: Adicionar capa, etiquetas e progresso aos cartões do Kanban
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.236Z'
labels:
  - pedido
  - kanban
milestone: m-1
dependencies:
  - LIFE-1
references:
  - docs/ROADMAP_PENDENTE.md
  - packages/contracts/src/work.ts
priority: medium
type: feature
ordinal: 8000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Exige campos novos no contrato da tarefa e nas regras do Firestore. Publicar as regras depende de autorização.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O cartão aceita capa opcional
- [ ] #2 O cartão aceita etiquetas com cor e nome
- [ ] #3 O cartão mostra progresso por checklist ou porcentagem
- [ ] #4 Tarefas antigas continuam abrindo e testes de regras cobrem os campos novos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
