---
id: LIFE-119
title: Publicar uma página de política de privacidade
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-30T13:19:40Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono em 2026-12-30: um link de política de privacidade, para configurar o Gmail no Google. A página precisa abrir sem login e descrever o que o app faz de verdade com os dados.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A página abre sem login em um endereço próprio, em desktop e celular
- [ ] #2 O texto descreve o uso dos dados do Google, os serviços externos, onde os dados ficam e como apagá-los, conferido com o código
- [ ] #3 O repositório não ganha dado pessoal
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
