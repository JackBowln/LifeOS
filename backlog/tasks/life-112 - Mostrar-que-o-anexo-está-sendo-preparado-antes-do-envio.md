---
id: LIFE-112
title: Mostrar que o anexo está sendo preparado antes do envio
status: Done
assignee:
  - '@claude'
created_date: '2026-12-28T10:36:09Z'
updated_date: '2027-01-02T05:32:05Z'
field_updated_at:
  status: '2027-01-02T05:32:05.323Z'
  assignee: '2027-01-02T05:27:01.200Z'
  content: '2027-01-02T05:32:05.323Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 112000
workflow_history:
  - at: '2026-12-28T10:36:09Z'
    status: To Do
  - at: '2027-01-02T05:27:01Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:32:05Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ao escolher um arquivo, o app confere a cota numa função do servidor antes de mostrar o progresso. Na primeira chamada isso pode levar alguns segundos, e a tela continua dizendo Nenhum arquivo, como se a escolha não tivesse funcionado. Visto em um E2E da LIFE-42 em 2026-12-28.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Logo após escolher o arquivo, o campo mostra que ele está sendo preparado, até o progresso ou um erro aparecer
- [x] #2 Escolher o arquivo de novo durante a preparação não cria um anexo repetido
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A linha do arquivo aparece na escolha com Preparando…, nas quatro telas que enviam anexos. A mesma escolha repetida durante o envio é ignorada (nome e tamanho), cancelar na preparação descarta o arquivo e o item não pode ser salvo antes do fim. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
