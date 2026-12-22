---
id: LIFE-73
title: Vincular cada morador da Casa à própria conta
status: To Do
assignee: []
created_date: '2026-12-22T16:47:26Z'
updated_date: '2026-12-22T17:50:40Z'
field_updated_at:
  content: '2026-12-22T17:50:40.999Z'
labels:
  - pedido
  - casa
milestone: m-0
dependencies: []
references:
  - docs/CASA_PARIDADE.md
  - packages/contracts/src/casa.ts
priority: high
type: feature
ordinal: 73000
workflow_history:
  - at: '2026-12-22T16:47:26Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. As pessoas da Casa são cadastros sem ligação com a conta de quem entra. A matriz de paridade prevê o vínculo por convite.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Cada pessoa só pode vincular a própria conta, por convite
- [ ] #2 Uma pessoa sem conta continua funcionando nas compras e acertos
- [ ] #3 Desfazer o vínculo preserva compras, saldos e acertos
- [ ] #4 Testes de regras impedem vincular a conta de outra pessoa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
