---
id: LIFE-79
title: Mostrar o desenho dos acordes na cifra
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T19:56:52Z'
updated_date: '2026-12-31T19:23:09Z'
field_updated_at:
  status: '2026-12-31T19:23:09.541Z'
  assignee: '2026-12-24T12:15:49.673Z'
  content: '2026-12-31T19:20:05.464Z'
labels:
  - musica
milestone: m-1
dependencies:
  - LIFE-76
priority: medium
type: feature
ordinal: 79000
workflow_history:
  - at: '2026-12-22T19:56:52Z'
    status: To Do
  - at: '2026-12-24T12:15:49Z'
    from: To Do
    status: In Progress
  - at: '2026-12-24T12:25:19Z'
    checked: {ac: [1, 2, 3, 4, 6], dod: [1, 2, 3]}
  - at: '2026-12-31T19:20:05Z'
    checked: {ac: [5]}
  - at: '2026-12-31T19:23:09Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A cifra diz qual acorde tocar, mas não como montá-lo. Mostrar o desenho de cada acorde no violão, com os dados do chords-db (MIT), e sugerir o capotraste que deixa as formas mais fáceis sem mudar o som. Ficou fora da LIFE-76 e foi ampliada pelo dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cada acorde conhecido mostra o desenho para violão, com alternativa em texto
- [x] #2 O desenho acompanha a troca de tom
- [x] #3 Acorde sem desenho na base aparece sem desenho, nunca com um inventado
- [x] #4 Quando ajuda, a tela sugere a casa do capotraste e mostra as formas mais fáceis, sem mudar o som, e dá para voltar
- [x] #5 Os desenhos aparecem na cifra colada e nos acordes vindos da base
- [x] #6 Os dados dos desenhos só são baixados ao abrir uma cifra, e uma falha neles não esconde a cifra
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Critério 5: pronto na cifra colada. Falta usar ChordShapesStrip.vue nos acordes vindos da base, na página de tocar (LIFE-94).

2026-12-31: os acordes vindos da base (LIFE-94) usam os mesmos desenhos, com E2E.
<!-- SECTION:NOTES:END -->
