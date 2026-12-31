---
id: LIFE-119
title: Publicar uma página de política de privacidade
status: Done
assignee:
  - '@claude'
created_date: '2026-12-30T13:19:40Z'
updated_date: '2026-12-30T13:47:49Z'
field_updated_at:
  status: '2026-12-30T13:47:49.078Z'
  content: '2026-12-30T13:47:49.078Z'
labels:
  - conexoes
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 119000
workflow_history:
  - at: '2026-12-30T13:19:41Z'
    status: In Progress
  - at: '2026-12-30T13:47:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono em 2026-12-30: um link de política de privacidade, para configurar o Gmail no Google. A página precisa abrir sem login e descrever o que o app faz de verdade com os dados.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A página abre sem login em um endereço próprio, em desktop e celular
- [x] #2 O texto descreve o uso dos dados do Google, os serviços externos, onde os dados ficam e como apagá-los, conferido com o código
- [x] #3 O repositório não ganha dado pessoal
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Política de privacidade em /privacidade.html, sem login. Publicada em 2026-12-30 na versão 0b75ce3, após CI verde. Verificado: E2E em desktop e celular, com acessibilidade no claro e no escuro, e a página no ar igual à do build. O texto foi conferido com o código, sem revisão jurídica. O app não tem exclusão de conta: a página orienta a pedir ao responsável.
<!-- SECTION:FINAL_SUMMARY:END -->
