---
id: LIFE-85
title: Esconder da Casa as ações que o leitor não pode usar
status: To Do
assignee: []
created_date: '2026-12-22T22:41:42Z'
labels:
  - casa
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 85000
workflow_history:
  - at: '2026-12-22T22:41:42Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Achado na LIFE-15. O convite entra como Leitor por padrão, mas Pessoas, Compras, Estoque, Cardápio e Acertos mostram botões que o servidor recusa com erro genérico. Acordos da casa já esconde.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O leitor vê os dados da Casa sem formulários nem botões de alteração
- [ ] #2 Dono e editor continuam com todas as ações
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
