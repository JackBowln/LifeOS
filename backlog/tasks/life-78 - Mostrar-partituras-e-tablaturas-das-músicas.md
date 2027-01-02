---
id: LIFE-78
title: Mostrar partituras e tablaturas das músicas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T19:56:52Z'
updated_date: '2027-01-02T04:18:52Z'
field_updated_at:
  status: '2027-01-02T04:18:52.762Z'
  assignee: '2027-01-02T04:12:11.372Z'
  content: '2027-01-02T04:18:52.762Z'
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
  - at: '2027-01-02T04:12:11Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:18:52Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parte separada da LIFE-76, aprovada pelo dono em 2026-12-22. Mostrar partituras MusicXML com OpenSheetMusicDisplay (BSD-3-Clause) e tablaturas Guitar Pro com alphaTab (MPL-2.0), a partir de arquivos do dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um arquivo MusicXML ou Guitar Pro pode ser anexado a uma música guardada, com origem e licença
- [x] #2 A partitura ou tablatura aparece na página da música, no celular e no desktop
- [x] #3 As bibliotecas só são baixadas ao abrir uma música com partitura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A música guardada aceita um arquivo MusicXML ou Guitar Pro com origem e licença, desenhado na página dela em desktop e celular, com escolha do instrumento. Usa só o alphaTab, que lê os dois formatos; o OpenSheetMusicDisplay ficou de fora (ADR-170). A biblioteca só é baixada ao abrir ou anexar uma partitura. Testado com arquivos gerados no teste, não com um arquivo real. Sem som. Não publicado: regras do Firestore vão antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
