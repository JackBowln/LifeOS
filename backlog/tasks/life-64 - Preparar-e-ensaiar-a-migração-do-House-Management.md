---
id: LIFE-64
title: Preparar e ensaiar a migração do House Management
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2027-01-02T03:15:54Z'
field_updated_at:
  status: '2027-01-02T03:15:54.696Z'
  assignee: '2027-01-02T03:07:03.887Z'
  content: '2027-01-02T03:15:54.696Z'
labels:
  - pedido
  - casa
milestone: m-2
dependencies:
  - LIFE-12
  - LIFE-13
  - LIFE-14
  - LIFE-63
  - LIFE-15
  - LIFE-81
references:
  - docs/CASA_PARIDADE.md
priority: low
type: feature
ordinal: 19000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
  - at: '2027-01-02T03:07:03Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T03:15:54Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Só simulação. A origem é apenas lida, e a migração de produção precisa de autorização separada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A importação do backup funciona em espaço de teste no emulador e pode ser repetida sem duplicar
- [x] #2 O relatório compara totais e saldos por pessoa e período
- [x] #3 A restauração foi ensaiada
- [x] #4 Há plano de reversão escrito
- [x] #5 Nenhum dado real entrou no repositório
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Ensaio da migração da Casa 6 só no emulador: conversão testada, comparação de totais e saldos, repetição sem duplicar, desfazer e importar de novo. Rodado com exemplos fictícios e com o backup real, que não tem compras nem acertos. Plano de reversão em docs/CASA_PARIDADE.md. A migração de produção não foi feita e precisa de autorização.
<!-- SECTION:FINAL_SUMMARY:END -->
