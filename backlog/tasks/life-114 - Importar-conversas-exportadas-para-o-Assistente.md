---
id: LIFE-114
title: Importar conversas exportadas para o Assistente
status: To Do
assignee: []
created_date: '2026-12-29T12:13:56Z'
labels:
  - ia
milestone: m-2
dependencies:
  - LIFE-49
priority: low
type: feature
ordinal: 114000
workflow_history:
  - at: '2026-12-29T12:13:57Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Saiu da LIFE-49 por escolha do dono em 2026-12-29. Trazer para o Assistente as conversas exportadas de outros assistentes de IA. Os formatos aceitos ainda serão definidos.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A pessoa vê uma prévia e confirma antes de qualquer gravação
- [ ] #2 As conversas importadas ficam privadas na conta e podem ser apagadas
- [ ] #3 Arquivo inválido ou grande demais é recusado com mensagem clara, sem gravar nada
- [ ] #4 O texto importado é tratado como dado, nunca como instrução
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
