---
id: LIFE-80
title: Completar os dados dos produtos do estoque
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T21:33:35Z'
updated_date: '2027-01-02T04:23:34Z'
field_updated_at:
  status: '2027-01-02T04:23:34.942Z'
  assignee: '2027-01-02T04:18:52.962Z'
  content: '2027-01-02T04:23:34.942Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-14
priority: low
ordinal: 80000
workflow_history:
  - at: '2026-12-22T21:33:36Z'
    status: To Do
  - at: '2027-01-02T04:18:52Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:23:34Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dados do House Management que ficaram fora da LIFE-14: validade, categoria, marca e a quem pertence cada produto.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Produto aceita validade, categoria, marca e dono opcionais
- [x] #2 O estoque avisa o que está perto de vencer
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Cada produto da Casa aceita validade, categoria, marca e dono, todos opcionais e recolhidos no formulário. O estoque lista o que vence em até 7 dias ou já venceu, se ainda houver quantidade. Somar, contar ou mudar a quantidade não apaga esses dados. Uma validade por produto, sem lotes. Não publicado: as regras do Firestore vão antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
