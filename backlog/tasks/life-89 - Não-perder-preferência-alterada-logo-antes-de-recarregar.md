---
id: LIFE-89
title: Não perder preferência alterada logo antes de recarregar
status: To Do
assignee: []
created_date: '2026-12-23T13:44:39Z'
updated_date: '2026-12-23T13:44:51Z'
field_updated_at:
  labels: '2026-12-23T13:44:51.111Z'
  content: '2026-12-23T13:44:51.111Z'
labels:
  - hoje
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 89000
workflow_history:
  - at: '2026-12-23T13:44:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ao mudar uma preferência (ex.: ocultar um bloco do Hoje) e recarregar antes de a gravação chegar à conta, a versão antiga da conta sobrescreve a do aparelho em bindRemote (core/preferences/preferences.store.ts) e a mudança se perde. O mesmo vale para gravação que falhou sem rede. Aparece como falha rara do E2E de despesas do Hoje (financas.spec.ts, LIFE-4): 1 em 80 repetições.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Mudança feita logo antes de recarregar continua valendo depois
- [ ] #2 Mudança feita em outro aparelho continua vencendo quando não há nada pendente neste
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
