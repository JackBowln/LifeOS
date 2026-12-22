---
id: LIFE-16
title: Adicionar relatórios e orçamentos à Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.517Z'
labels:
  - pedido
  - casa
milestone: m-2
dependencies:
  - LIFE-12
references:
  - docs/CASA_PARIDADE.md
priority: low
type: feature
ordinal: 18000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Equivale ao relatório de despesas da origem, com orçamentos da fase 6.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O relatório mostra gastos por pessoa, casal e período
- [ ] #2 Há orçamento por categoria com alerta
- [ ] #3 Os gráficos são acessíveis
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
