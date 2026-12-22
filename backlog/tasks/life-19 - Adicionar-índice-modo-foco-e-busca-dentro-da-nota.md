---
id: LIFE-19
title: Adicionar índice, modo foco e busca dentro da nota
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T23:36:19Z'
field_updated_at:
  status: '2026-12-22T23:36:19.827Z'
  assignee: '2026-12-22T23:24:42.213Z'
  content: '2026-12-22T23:36:19.827Z'
labels:
  - pedido
  - notas
milestone: m-2
dependencies:
  - LIFE-10
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 22000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T23:24:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T23:36:19Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O índice é gerado pelos títulos
- [x] #2 O modo foco esconde o restante da interface
- [x] #3 A busca destaca e percorre os resultados
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Índice pelos títulos, busca com destaque (Ctrl/Cmd+F no editor) e modo foco (ADR-106). Só a tela muda. Verificado: lint, tipos, unitários, build, regras 155, E2E 312 (2 pulados) em desktop e celular, teste novo repetido 16 vezes. Não verificado: Firefox, Safari, produção. Índice e busca só no modo Visual. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
