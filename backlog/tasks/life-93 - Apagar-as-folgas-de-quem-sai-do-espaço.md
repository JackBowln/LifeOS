---
id: LIFE-93
title: Apagar as folgas de quem sai do espaço
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T17:08:29Z'
updated_date: '2027-01-02T05:01:25Z'
field_updated_at:
  status: '2027-01-02T05:01:25.367Z'
  assignee: '2027-01-02T04:58:17.247Z'
  content: '2027-01-02T05:01:25.367Z'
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
  - at: '2027-01-02T04:58:17Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:01:25Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sobra da LIFE-90. Quem sai ou é removido de um espaço some da página Folgas, mas os períodos continuam gravados e os outros membros ainda conseguem lê-los fora da tela. A saída e a remoção são feitas no servidor (functions), que é onde apagar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sair do espaço apaga os períodos da pessoa nele
- [x] #2 Remover um membro apaga os períodos dele nesse espaço
- [x] #3 Os períodos das outras pessoas não mudam
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Sair, ser removido ou excluir a conta apaga, na mesma transação que tira o acesso, as folgas da pessoa naquele espaço; as dos outros ficam. As telas avisam antes (ADR-175). Sair testado com funções e banco no emulador e na tela; remover, por teste de unidade sobre a mesma função. Períodos de quem saiu antes continuam gravados. Não publicado: funções antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
