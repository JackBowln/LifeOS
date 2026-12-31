---
id: LIFE-124
title: Dividir os E2E do CI em oito partes
status: Done
assignee: []
created_date: '2026-12-31T16:41:15Z'
updated_date: '2026-12-31T16:59:10Z'
field_updated_at:
  content: '2026-12-31T16:59:10.500Z'
  status: '2026-12-31T16:59:10.500Z'
labels:
  - qualidade
milestone: m-1
dependencies:
  - LIFE-91
priority: medium
type: chore
ordinal: 124000
workflow_history:
  - at: '2026-12-31T16:41:15Z'
    status: In Progress
  - at: '2026-12-31T16:41:53Z'
    checked: {ac: [1]}
  - at: '2026-12-31T16:59:04Z'
    checked: {ac: [2], dod: [1, 2, 3]}
  - at: '2026-12-31T16:59:10Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono em 2026-12-31. Com quatro partes, três levaram de 22 a 24 minutos no CI, e o limite é 25. Uma já foi cancelada por tempo sem nenhum teste falhar, o que atrasou uma publicação.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Os E2E rodam no CI em oito partes, com os mesmos testes e navegadores de antes, sem repetir nem perder nenhum
- [x] #2 No CI da main, todas as partes passam e cada uma termina em menos de 18 minutos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Os E2E rodam em oito partes paralelas, e o total vem da lista em ci.yml. As partes somam os mesmos 1108 testes. Verificado no CI 53001611663 (61a7db0): todas passaram, de 6,7 a 16,4 minutos, contra 24 na mais longa com quatro partes. Sem tela nova: o item de E2E vale pela própria suíte, em desktop e celular. Dois testes passaram só na repetição automática (Hoje no Firefox e Anexos no WebKit); causa não investigada.
<!-- SECTION:FINAL_SUMMARY:END -->
