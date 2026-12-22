---
id: LIFE-13
title: Completar o rateio e a explicação do cálculo na Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.305Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Já existem divisão igual, percentual e por valor fixo.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Há rateio por item, quantidade, peso e fixo mais proporcional
- [ ] #2 A compra mostra como o valor de cada pessoa foi calculado
- [ ] #3 Testes cobrem descontos, devoluções, pagamentos parciais, saída de morador e edições concorrentes
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
