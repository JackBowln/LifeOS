---
id: LIFE-8
title: Adicionar capa, etiquetas e progresso aos cartões do Kanban
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T20:07:39Z'
field_updated_at:
  status: '2026-12-22T20:07:39.393Z'
  assignee: '2026-12-22T19:58:04.399Z'
  content: '2026-12-22T20:07:39.393Z'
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
  - at: '2026-12-22T19:58:04Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T20:07:39Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Exige campos novos no contrato da tarefa e nas regras do Firestore. Publicar as regras depende de autorização.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O cartão aceita capa opcional
- [x] #2 O cartão aceita etiquetas com cor e nome
- [x] #3 O cartão mostra progresso por checklist ou porcentagem
- [x] #4 Tarefas antigas continuam abrindo e testes de regras cobrem os campos novos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Capa por anexo de imagem, até 5 etiquetas com nome e cor e progresso por checklist ou porcentagem (ADR-093). Campos opcionais, gravados só quando usados. A limpeza de anexos passa a poupar as capas. Verificado: lint, tipos, unitários, build, 135 testes de regras e E2E em desktop e celular. Não verificado: Storage e regras em produção, ainda não publicadas.
<!-- SECTION:FINAL_SUMMARY:END -->
