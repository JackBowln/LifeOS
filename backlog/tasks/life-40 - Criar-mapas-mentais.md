---
id: LIFE-40
title: Criar mapas mentais
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-24T09:57:43Z'
field_updated_at:
  status: '2026-12-24T09:57:43.477Z'
  assignee: '2026-12-24T09:47:51.120Z'
  content: '2026-12-24T09:57:43.477Z'
labels:
  - planejamento
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 43000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-24T09:47:51Z'
    from: To Do
    status: In Progress
  - at: '2026-12-24T09:57:43Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível criar, ligar, editar e desfazer nós
- [x] #2 Há alternativa acessível em lista
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Mapas mentais no espaço ativo (ADR-128): criar, ligar, mover, editar, excluir, desfazer e refazer ideias em desenho (Vue Flow) ou em lista, com salvamento automático e aviso de conflito. Verificado com testes unitários, regras e E2E em desktop, celular simulado e WebKit. Não verificado: Firefox, celular real e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
