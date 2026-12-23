---
id: LIFE-87
title: Clique em texto do editor de notas não pode rolar a página
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T00:45:43Z'
updated_date: '2026-12-23T11:17:50Z'
field_updated_at:
  status: '2026-12-23T11:17:50.583Z'
  content: '2026-12-23T11:17:50.584Z'
labels:
  - notas
milestone: m-1
dependencies: []
priority: high
type: bug
ordinal: 87000
workflow_history:
  - at: '2026-12-23T00:45:43Z'
    status: To Do
  - at: '2026-12-23T11:17:50Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O CI da LIFE-19 a LIFE-21 falhou no Firefox e no WebKit: ao apertar o botão do mouse logo abaixo da barra do editor, a página rolava sob o ponteiro e o clique num link [[nota]] caía na barra. Três testes também dependiam do tempo ou de comportamento só do Chromium.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Clicar num link logo abaixo da barra abre a nota
- [x] #2 O teste falha no código antigo e passa no novo
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Apertar o botão do mouse no editor não rola mais a página. O teste do link falha no Chromium com o código antigo e passa no novo, também no WebKit. Os testes de exportar, histórico e relatórios da Casa deixaram de depender do tempo ou do navegador. Falta o CI confirmar no Firefox.
<!-- SECTION:FINAL_SUMMARY:END -->
