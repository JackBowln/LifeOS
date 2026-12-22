---
id: LIFE-74
title: Acompanhar preços de produtos da Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:47:26Z'
labels:
  - pedido
  - casa
milestone: m-2
dependencies:
  - LIFE-14
references:
  - docs/CASA_PARIDADE.md
priority: low
type: feature
ordinal: 74000
workflow_history:
  - at: '2026-12-22T16:47:26Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Equivale ao priceWatch do House Management (linha 13 da matriz). Falta o dono decidir a fonte dos preços e onde a rotina roda, sem serviço pago não autorizado.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A fonte, a frequência e o local da rotina foram decididos pelo dono e registrados
- [ ] #2 Cada produto mostra o último preço com data e fonte
- [ ] #3 Sem preço coletado, o produto aparece sem valor, nunca com estimativa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
