---
id: LIFE-110
title: Vincular documentos pessoais a outros registros
status: Done
assignee:
  - '@claude'
created_date: '2026-12-27T22:18:51Z'
updated_date: '2027-01-02T05:27:01Z'
field_updated_at:
  status: '2027-01-02T05:27:01.027Z'
  assignee: '2027-01-02T05:20:47.600Z'
  content: '2027-01-02T05:27:01.027Z'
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
  - at: '2027-01-02T05:20:47Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:27:01Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A LIFE-41 vincula só registros do espaço. Documentos são da conta, então guardar o vínculo no espaço revelaria aos outros membros que o documento existe. O vínculo precisa ficar na conta do dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um documento pode ser vinculado a uma viagem ou tarefa e aberto nos dois sentidos
- [x] #2 Outros membros do espaço não veem o vínculo nem o documento, com teste de regras
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Documento vinculado a viagem, tarefa e outros registros, aberto nos dois sentidos. O vínculo fica na conta do dono, em coleção própria; os outros membros não o veem, com teste de regras e de tela (ADR-178). Não publicado: exige publicar as regras do Firestore antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
