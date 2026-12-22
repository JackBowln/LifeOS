---
id: LIFE-85
title: Esconder da Casa as ações que o leitor não pode usar
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T22:41:42Z'
updated_date: '2026-12-22T22:51:04Z'
field_updated_at:
  status: '2026-12-22T22:51:04.752Z'
  assignee: '2026-12-22T22:43:57.166Z'
  content: '2026-12-22T22:51:04.752Z'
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
  - at: '2026-12-22T22:43:57Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T22:51:04Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Achado na LIFE-15. O convite entra como Leitor por padrão, mas Pessoas, Compras, Estoque, Cardápio e Acertos mostram botões que o servidor recusa com erro genérico. Acordos da casa já esconde.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O leitor vê os dados da Casa sem formulários nem botões de alteração
- [x] #2 Dono e editor continuam com todas as ações
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Leitores veem todas as abas da Casa sem formulários nem botões de alteração; o cardápio aparece como texto e a aba Nova compra some. Só resta desfazer o próprio vínculo, que o servidor aceita. Sem mudança em regras ou funções. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
