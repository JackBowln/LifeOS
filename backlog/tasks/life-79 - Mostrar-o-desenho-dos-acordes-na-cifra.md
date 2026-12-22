---
id: LIFE-79
title: Mostrar o desenho dos acordes na cifra
status: To Do
assignee: []
created_date: '2026-12-22T19:56:52Z'
labels:
  - musica
milestone: m-2
dependencies:
  - LIFE-76
priority: low
type: feature
ordinal: 79000
workflow_history:
  - at: '2026-12-22T19:56:52Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ficou fora da LIFE-76. Mostrar como montar cada acorde da cifra no violão, com os dados do chords-db (MIT).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Cada acorde conhecido mostra o desenho para violão, com alternativa em texto
- [ ] #2 O desenho acompanha a troca de tom
- [ ] #3 Acorde sem desenho na base aparece sem desenho, nunca com um inventado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
