---
id: LIFE-84
title: Dar baixa no estoque pelo cardápio
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T22:25:43Z'
updated_date: '2027-01-02T04:43:04Z'
field_updated_at:
  status: '2027-01-02T04:43:04.641Z'
  assignee: '2027-01-02T04:38:26.158Z'
  content: '2027-01-02T04:43:04.641Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-63
priority: low
type: feature
ordinal: 84000
workflow_history:
  - at: '2026-12-22T22:25:43Z'
    status: To Do
  - at: '2027-01-02T04:38:26Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:43:04Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Previsto na ADR-097 e fora dos critérios da LIFE-63.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um prato feito desconta os ingredientes do estoque só após revisão
- [x] #2 O mesmo dia não desconta duas vezes
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Na aba Cardápio, Pratos feitos desconta do estoque os produtos que a pessoa conferir, sem passar do que há. A marca do dia é gravada no mesmo lote das quantidades e as regras impedem a segunda (ADR-172). Sem desfazer: um engano se corrige no Estoque. Não publicado: regras do Firestore antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
