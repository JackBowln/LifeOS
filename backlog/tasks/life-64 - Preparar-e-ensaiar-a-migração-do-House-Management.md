---
id: LIFE-64
title: Preparar e ensaiar a migração do House Management
status: To Do
assignee: []
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T22:02:22Z'
field_updated_at:
  content: '2026-12-22T22:02:22.117Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Só simulação. A origem é apenas lida, e a migração de produção precisa de autorização separada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A importação do backup funciona em espaço de teste no emulador e pode ser repetida sem duplicar
- [ ] #2 O relatório compara totais e saldos por pessoa e período
- [ ] #3 A restauração foi ensaiada
- [ ] #4 Há plano de reversão escrito
- [ ] #5 Nenhum dado real entrou no repositório
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
