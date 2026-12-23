---
id: LIFE-93
title: Apagar as folgas de quem sai do espaço
status: To Do
assignee: []
created_date: '2026-12-23T17:08:29Z'
labels:
  - espacos
milestone: m-2
dependencies: []
priority: low
type: feature
ordinal: 93000
workflow_history:
  - at: '2026-12-23T17:08:29Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sobra da LIFE-90. Quem sai ou é removido de um espaço some da página Folgas, mas os períodos continuam gravados e os outros membros ainda conseguem lê-los fora da tela. A saída e a remoção são feitas no servidor (functions), que é onde apagar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Sair do espaço apaga os períodos da pessoa nele
- [ ] #2 Remover um membro apaga os períodos dele nesse espaço
- [ ] #3 Os períodos das outras pessoas não mudam
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
