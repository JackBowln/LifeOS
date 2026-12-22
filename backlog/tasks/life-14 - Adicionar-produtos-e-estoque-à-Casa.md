---
id: LIFE-14
title: Adicionar produtos e estoque à Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T21:35:07Z'
field_updated_at:
  status: '2026-12-22T21:35:07.157Z'
  assignee: '2026-12-22T21:24:00.838Z'
  content: '2026-12-22T21:35:07.157Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies: []
references:
  - docs/CASA_PARIDADE.md
priority: medium
type: feature
ordinal: 15000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T21:24:00Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T21:35:07Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Recursos do House Management ainda sem equivalente no LifeOS.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Há catálogo de produtos e estoque com quantidade
- [x] #2 Itens comprados podem entrar no estoque após confirmação
- [x] #3 O estoque aceita ditado por voz quando o navegador suporta
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Aba Estoque na Casa: produtos com quantidade, unidade, mínimo e local. Itens de uma compra entram no estoque após revisão, uma vez por compra. Contagem por texto ou ditado do navegador, com revisão. ADR-097. Verificado: lint, tipos, unitários, regras, build e E2E da Casa em desktop e celular emulado. O ditado foi testado com um reconhecedor simulado; falta testar com microfone real. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
