---
id: LIFE-91
title: Dividir os E2E do CI em partes paralelas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T15:27:35Z'
updated_date: '2026-12-23T15:43:14Z'
field_updated_at:
  status: '2026-12-23T15:43:06.693Z'
  labels: '2026-12-23T15:27:51.216Z'
  content: '2026-12-23T15:43:14.822Z'
labels:
  - qualidade
milestone: m-1
dependencies: []
priority: medium
type: chore
ordinal: 91000
workflow_history:
  - at: '2026-12-23T15:27:35Z'
    status: In Progress
  - at: '2026-12-23T15:43:06Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2]}
  - at: '2026-12-23T15:43:14Z'
    checked: {dod: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono em 2026-12-23. O CI da LIFE-31 foi cancelado ao passar de 40 minutos: os E2E levaram 36 e meio e o ensaio de backup foi cortado. Nenhum teste falhou.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Os E2E rodam no CI em partes paralelas, com os mesmos testes e navegadores de antes
- [x] #2 O CI da main termina com sucesso em menos de 25 minutos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Os E2E rodam em quatro partes paralelas (E2E_PARTE=n/4), com emuladores próprios; a verificação geral e o ensaio de backup rodam em outro job. As partes somam os mesmos 712 testes. Verificado no CI 51369000520 (d827845): sucesso em 11 minutos, contra o limite de 40 estourado antes.
<!-- SECTION:FINAL_SUMMARY:END -->
