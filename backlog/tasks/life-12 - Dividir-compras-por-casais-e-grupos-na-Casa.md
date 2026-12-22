---
id: LIFE-12
title: Dividir compras por casais e grupos na Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T21:19:29Z'
field_updated_at:
  status: '2026-12-22T21:19:29.501Z'
  assignee: '2026-12-22T21:16:01.642Z'
  content: '2026-12-22T21:19:29.501Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies: []
references:
  - docs/CASA_PARIDADE.md
  - packages/contracts/src/casa.ts
priority: medium
type: feature
ordinal: 13000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T21:16:01Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T21:19:29Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O incremento 1 (ADR-084) divide só entre pessoas.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível cadastrar casais e grupos personalizados
- [x] #2 Uma compra pode ser dividida por casal ou grupo
- [x] #3 A soma das cotas é exata em centavos
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Casais e grupos cadastrados em Casa > Pessoas (criar, editar, desativar). Em Nova compra, 'Dividir entre' divide só entre os membros ativos, e o servidor confere os membros. A compra guarda o grupo e o histórico o mostra. ADR-096. Verificado: lint, tipos, unitários, regras, build e E2E da Casa em desktop e celular emulado. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
