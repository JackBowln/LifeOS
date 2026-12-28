---
id: LIFE-110
title: Vincular documentos pessoais a outros registros
status: To Do
assignee: []
created_date: '2026-12-27T22:18:51Z'
labels:
  - planejamento
milestone: m-2
dependencies:
  - LIFE-41
priority: low
type: feature
ordinal: 110000
workflow_history:
  - at: '2026-12-27T22:18:52Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A LIFE-41 vincula só registros do espaço. Documentos são da conta, então guardar o vínculo no espaço revelaria aos outros membros que o documento existe. O vínculo precisa ficar na conta do dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Um documento pode ser vinculado a uma viagem ou tarefa e aberto nos dois sentidos
- [ ] #2 Outros membros do espaço não veem o vínculo nem o documento, com teste de regras
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
