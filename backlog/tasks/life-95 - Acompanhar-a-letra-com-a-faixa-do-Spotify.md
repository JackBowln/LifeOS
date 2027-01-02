---
id: LIFE-95
title: Acompanhar a letra com a faixa do Spotify
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T11:50:41Z'
updated_date: '2027-01-02T05:08:44Z'
field_updated_at:
  status: '2027-01-02T05:08:44.240Z'
  assignee: '2027-01-02T05:01:30.517Z'
  content: '2027-01-02T05:08:44.240Z'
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
  - at: '2027-01-02T05:01:30Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:08:44Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Quem toca violão não tem mãos livres para rolar a letra. Destacar o verso atual e rolar a letra junto com a faixa que toca no Spotify, quando a LRCLIB tiver letra sincronizada. Usa a posição que o Spotify já informa, sem mudança no servidor. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Com a faixa tocando no Spotify e letra sincronizada, o verso atual fica destacado e visível
- [x] #2 Rolar com a mão pausa o acompanhamento, e um toque volta ao verso atual
- [x] #3 Dá para adiantar ou atrasar a letra em passos de meio segundo
- [x] #4 Pausar ou trocar a faixa para o acompanhamento na atualização seguinte
- [x] #5 Sem letra sincronizada ou com outra faixa tocando, a tela explica e mostra a letra parada
- [x] #6 O movimento reduzido é respeitado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Na faixa e na música salva, Acompanhar a música destaca o verso atual e rola a letra com o Spotify. Rolar com a mão segura a letra, Voltar ao verso atual solta, e há ajuste de meio segundo. Sem tempos ou com outra faixa, a tela explica (ADR-176). Testado com Spotify, LRCLIB e relógio simulados, com movimento reduzido. Falta medir o atraso com a conta real, fone e caixa Bluetooth. Não publicado: só o site.
<!-- SECTION:FINAL_SUMMARY:END -->
