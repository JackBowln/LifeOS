---
id: LIFE-111
title: Corrigir seleção perdida no leitor de PDF
status: Done
assignee:
  - '@claude'
created_date: '2026-12-28T10:10:50Z'
updated_date: '2026-12-28T10:17:59Z'
field_updated_at:
  status: '2026-12-28T10:17:59.366Z'
  content: '2026-12-28T10:17:59.366Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
priority: medium
type: bug
ordinal: 111000
workflow_history:
  - at: '2026-12-28T10:10:51Z'
    status: In Progress
  - at: '2026-12-28T10:17:59Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
No leitor de PDF, o texto da página aparece alguns quadros antes de o leitor aceitar a seleção. Quem seleciona nesse intervalo não vê o trecho na anotação, sem aviso. O defeito apareceu como falha do teste de anotações no CI (WebKit).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um trecho selecionado antes de a página terminar de montar entra na anotação, com teste que atrasa os quadros
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O leitor esperava dois quadros antes de aceitar seleção, para contornar a transição de 0,01 ms que o CSS global aplica com movimento reduzido. A camada de texto deixou de ter transição, a espera saiu e a seleção já existente é relida quando a página fica pronta. Teste com quadros atrasados falhava antes e passa agora nos quatro navegadores. Não testado em celular físico.
<!-- SECTION:FINAL_SUMMARY:END -->
