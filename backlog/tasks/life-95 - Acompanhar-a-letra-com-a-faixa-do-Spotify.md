---
id: LIFE-95
title: Acompanhar a letra com a faixa do Spotify
status: To Do
assignee: []
created_date: '2026-12-24T11:50:41Z'
labels:
  - pedido
  - musica
milestone: m-2
dependencies:
  - LIFE-94
priority: low
type: feature
ordinal: 95000
workflow_history:
  - at: '2026-12-24T11:50:41Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Quem toca violão não tem mãos livres para rolar a letra. Destacar o verso atual e rolar a letra junto com a faixa que toca no Spotify, quando a LRCLIB tiver letra sincronizada. Usa a posição que o Spotify já informa, sem mudança no servidor. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Com a faixa tocando no Spotify e letra sincronizada, o verso atual fica destacado e visível
- [ ] #2 Rolar com a mão pausa o acompanhamento, e um toque volta ao verso atual
- [ ] #3 Dá para adiantar ou atrasar a letra em passos de meio segundo
- [ ] #4 Pausar ou trocar a faixa para o acompanhamento na atualização seguinte
- [ ] #5 Sem letra sincronizada ou com outra faixa tocando, a tela explica e mostra a letra parada
- [ ] #6 O movimento reduzido é respeitado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
