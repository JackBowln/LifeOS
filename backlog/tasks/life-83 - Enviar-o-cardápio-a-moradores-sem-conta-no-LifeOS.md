---
id: LIFE-83
title: Enviar o cardápio a moradores sem conta no LifeOS
status: To Do
assignee: []
created_date: '2026-12-22T22:25:43Z'
labels:
  - casa
milestone: m-2
dependencies:
  - LIFE-63
priority: low
type: feature
ordinal: 83000
workflow_history:
  - at: '2026-12-22T22:25:43Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O envio da LIFE-63 vai só para membros do espaço com e-mail confirmado. A Casa 6 tinha uma lista de endereços. Como o cadastro é aberto, uma lista livre permitiria spam (ADR-101).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Só recebe quem confirmou o próprio endereço
- [ ] #2 Quem recebe pode sair da lista
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
