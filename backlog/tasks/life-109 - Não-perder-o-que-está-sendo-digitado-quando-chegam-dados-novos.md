---
id: LIFE-109
title: Não perder o que está sendo digitado quando chegam dados novos
status: To Do
assignee: []
created_date: '2026-12-25T22:53:48Z'
labels:
  - tarefas
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 109000
workflow_history:
  - at: '2026-12-25T22:53:48Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Alguns campos só guardam o texto quando a pessoa sai deles. Se dados novos chegarem enquanto ela digita, o campo volta ao valor antigo, sem aviso. O campo de minutos estimados da tarefa foi corrigido junto com a LIFE-101. Restam quatro com o mesmo padrão: nome do mapa mental (MapEditor.vue), nome e limite de cada coluna do quadro (BoardColumnsPanel.vue) e porcentagem da tarefa (TaskCardDetails.vue). A perda nesses quatro foi deduzida da leitura do código, ainda não reproduzida.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Dados que chegam durante a digitação não apagam o texto dos quatro campos
- [ ] #2 Sair do campo continua gravando o valor, e uma gravação recusada volta a mostrar o valor salvo
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
