---
id: LIFE-18
title: Ligar notas com [[links]] e backlinks
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T23:22:32Z'
field_updated_at:
  status: '2026-12-22T23:22:32.446Z'
  assignee: '2026-12-22T23:16:45.571Z'
  content: '2026-12-22T23:22:32.446Z'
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
ordinal: 21000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T23:16:45Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T23:22:32Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parte do pedido de notas no estilo Obsidian.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [[nota]] cria um link navegável
- [x] #2 A nota mostra quais notas apontam para ela
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Links [[nota]] navegáveis no editor visual, lista de notas ao digitar [[, seções 'Links desta nota' e 'Notas que apontam para esta' (ADR-105). Só a tela muda. Verificado: lint, tipos, unitários, build, regras 155, E2E 310 (2 pulados) em desktop e celular. Não verificado: Firefox, Safari, produção. Renomear nota quebra links: LIFE-86. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
