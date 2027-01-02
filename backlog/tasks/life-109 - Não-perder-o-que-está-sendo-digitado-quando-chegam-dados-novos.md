---
id: LIFE-109
title: Não perder o que está sendo digitado quando chegam dados novos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T22:53:48Z'
updated_date: '2027-01-02T05:20:47Z'
field_updated_at:
  status: '2027-01-02T05:20:47.413Z'
  assignee: '2027-01-02T05:14:58.452Z'
  content: '2027-01-02T05:20:47.413Z'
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
  - at: '2027-01-02T05:14:58Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:20:47Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Alguns campos só guardam o texto quando a pessoa sai deles. Se dados novos chegarem enquanto ela digita, o campo volta ao valor antigo, sem aviso. O campo de minutos estimados da tarefa foi corrigido junto com a LIFE-101. Restam quatro com o mesmo padrão: nome do mapa mental (MapEditor.vue), nome e limite de cada coluna do quadro (BoardColumnsPanel.vue) e porcentagem da tarefa (TaskCardDetails.vue). A perda nesses quatro foi deduzida da leitura do código, ainda não reproduzida.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Dados que chegam durante a digitação não apagam o texto dos quatro campos
- [x] #2 Sair do campo continua gravando o valor, e uma gravação recusada volta a mostrar o valor salvo
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Os quatro campos usam shared/ui/CommitInput.vue, que guarda o texto até a pessoa sair. A perda foi reproduzida nas três telas sem a correção. Nas colunas do quadro, o teste provoca a atualização por script, porque as preferências só chegam da conta ao entrar. Não publicado: só o site.
<!-- SECTION:FINAL_SUMMARY:END -->
