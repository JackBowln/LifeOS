---
id: LIFE-81
title: Completar pagadores, taxas e exclusão nas compras da Casa
status: To Do
assignee: []
created_date: '2026-12-22T22:01:24Z'
labels:
  - casa
milestone: m-1
dependencies:
  - LIFE-13
references:
  - docs/CASA_PARIDADE.md
priority: medium
type: feature
ordinal: 81000
workflow_history:
  - at: '2026-12-22T22:01:24Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ficou fora da LIFE-13. A Casa 6 aceita vários pagadores, desconto geral, taxas e quantidade decimal; sem isso, a simulação da LIFE-64 não bate. Hoje uma compra pode ser corrigida, mas não excluída.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Uma compra pode ter mais de um pagador, e a soma paga é igual ao total
- [ ] #2 Desconto geral, taxa de entrega e sacolas são divididos entre os itens
- [ ] #3 A quantidade do item aceita até três casas decimais
- [ ] #4 Uma compra pode ser excluída com confirmação, e os saldos são refeitos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
