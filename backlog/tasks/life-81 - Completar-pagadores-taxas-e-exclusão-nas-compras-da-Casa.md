---
id: LIFE-81
title: Completar pagadores, taxas e exclusão nas compras da Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T22:01:24Z'
updated_date: '2026-12-22T22:10:42Z'
field_updated_at:
  status: '2026-12-22T22:10:42.545Z'
  assignee: '2026-12-22T22:04:14.769Z'
  content: '2026-12-22T22:10:42.545Z'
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
  - at: '2026-12-22T22:04:14Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T22:10:42Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ficou fora da LIFE-13. A Casa 6 aceita vários pagadores, desconto geral, taxas e quantidade decimal; sem isso, a simulação da LIFE-64 não bate. Hoje uma compra pode ser corrigida, mas não excluída.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma compra pode ter mais de um pagador, e a soma paga é igual ao total
- [x] #2 Desconto geral, taxa de entrega e sacolas são divididos entre os itens
- [x] #3 A quantidade do item aceita até três casas decimais
- [x] #4 Uma compra pode ser excluída com confirmação, e os saldos são refeitos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Mais de um pagador, desconto geral, entrega e sacolas, quantidade com até três casas e exclusão com confirmação (função nova deleteCasaPurchase; o registro fica guardado). ADR-100. Também corrige a ordem alfabética das pessoas no formulário, perdida na LIFE-13. Não publicado. Não há tela para restaurar compra excluída.
<!-- SECTION:FINAL_SUMMARY:END -->
