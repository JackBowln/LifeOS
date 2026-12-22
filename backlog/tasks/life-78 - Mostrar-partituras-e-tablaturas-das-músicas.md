---
id: LIFE-78
title: Mostrar partituras e tablaturas das músicas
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
ordinal: 78000
workflow_history:
  - at: '2026-12-22T19:56:52Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parte separada da LIFE-76, aprovada pelo dono em 2026-12-22. Mostrar partituras MusicXML com OpenSheetMusicDisplay (BSD-3-Clause) e tablaturas Guitar Pro com alphaTab (MPL-2.0), a partir de arquivos do dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Um arquivo MusicXML ou Guitar Pro pode ser anexado a uma música guardada, com origem e licença
- [ ] #2 A partitura ou tablatura aparece na página da música, no celular e no desktop
- [ ] #3 As bibliotecas só são baixadas ao abrir uma música com partitura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
