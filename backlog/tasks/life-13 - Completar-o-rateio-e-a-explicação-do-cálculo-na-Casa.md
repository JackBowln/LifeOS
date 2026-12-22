---
id: LIFE-13
title: Completar o rateio e a explicação do cálculo na Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T22:02:22Z'
field_updated_at:
  status: '2026-12-22T22:02:22.180Z'
  assignee: '2026-12-22T21:50:42.215Z'
  content: '2026-12-22T22:02:22.180Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies:
  - LIFE-12
references:
  - docs/CASA_PARIDADE.md
priority: medium
type: feature
ordinal: 14000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T21:50:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T22:02:22Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Completar as formas de divisão da compra, mostrar a conta de cada pessoa e permitir corrigir uma compra registrada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Há rateio por item, quantidade, peso e fixo mais proporcional
- [x] #2 A compra mostra como o valor de cada pessoa foi calculado
- [x] #3 Testes cobrem descontos, devoluções, pagamentos parciais, saída de morador e edições concorrentes
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Divisão item por item, por quantidade, peso e valor fixo com o resto por partes. Conta de cada pessoa antes de registrar e no Histórico. Também: devolução, edição de compra com recusa de versão desatualizada e acerto parcial, inclusive de quem saiu da casa. ADR-099. Não publicado. Ficou fora (LIFE-81): vários pagadores, desconto geral, taxas, quantidade decimal e exclusão.
<!-- SECTION:FINAL_SUMMARY:END -->
