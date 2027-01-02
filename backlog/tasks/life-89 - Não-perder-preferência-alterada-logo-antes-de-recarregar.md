---
id: LIFE-89
title: Não perder preferência alterada logo antes de recarregar
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T13:44:39Z'
updated_date: '2027-01-02T04:58:17Z'
field_updated_at:
  status: '2027-01-02T04:58:17.047Z'
  assignee: '2027-01-02T04:53:16.413Z'
  labels: '2026-12-23T13:44:51.111Z'
  content: '2027-01-02T04:58:17.047Z'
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
  - at: '2027-01-02T04:53:16Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:58:17Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ao mudar uma preferência (ex.: ocultar um bloco do Hoje) e recarregar antes de a gravação chegar à conta, a versão antiga da conta sobrescreve a do aparelho em bindRemote (core/preferences/preferences.store.ts) e a mudança se perde. O mesmo vale para gravação que falhou sem rede. Aparece como falha rara do E2E de despesas do Hoje (financas.spec.ts, LIFE-4): 1 em 80 repetições.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Mudança feita logo antes de recarregar continua valendo depois
- [x] #2 Mudança feita em outro aparelho continua vencendo quando não há nada pendente neste
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Os campos mudados ficam guardados no aparelho, ligados à conta, até ela confirmar a gravação; ao abrir de novo, vão por cima do que veio da conta e são enviados. Sem nada pendente, outro aparelho continua vencendo. Sair da conta apaga o pendente (ADR-174). O teste de despesas que falhava 1 em 80 passou 80 de 80. Não publicado: só o site.
<!-- SECTION:FINAL_SUMMARY:END -->
