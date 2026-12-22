---
id: LIFE-86
title: Atualizar os links ao renomear uma nota
status: To Do
assignee: []
created_date: '2026-12-22T23:22:32Z'
updated_date: '2026-12-22T23:22:42Z'
field_updated_at:
  content: '2026-12-22T23:22:42.630Z'
labels:
  - notas
milestone: m-2
dependencies:
  - LIFE-18
priority: low
type: feature
ordinal: 86000
workflow_history:
  - at: '2026-12-22T23:22:32Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os links entre notas usam o título ([[nota]], ADR-105). Renomear uma nota deixa sem destino os links que apontavam para ela. Ficou de fora da LIFE-18.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Renomear uma nota mantém funcionando os links que apontavam para ela
- [ ] #2 A mudança nas outras notas respeita a versão salva e não sobrescreve edição de outra pessoa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
