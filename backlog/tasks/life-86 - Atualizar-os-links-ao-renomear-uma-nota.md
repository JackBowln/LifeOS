---
id: LIFE-86
title: Atualizar os links ao renomear uma nota
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T23:22:32Z'
updated_date: '2027-01-02T04:51:30Z'
field_updated_at:
  status: '2027-01-02T04:51:30.532Z'
  assignee: '2027-01-02T04:43:04.833Z'
  content: '2027-01-02T04:51:30.532Z'
labels:
  - notas
milestone: m-2
dependencies:
  - LIFE-18
priority: low
type: feature
ordinal: 86000
workflow_history:
  - at: '2026-12-22T23:22:32Z'
    status: To Do
  - at: '2027-01-02T04:43:04Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:51:30Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Os links entre notas usam o título ([[nota]], ADR-105). Renomear uma nota deixa sem destino os links que apontavam para ela. Ficou de fora da LIFE-18.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Renomear uma nota mantém funcionando os links que apontavam para ela
- [x] #2 A mudança nas outras notas respeita a versão salva e não sobrescreve edição de outra pessoa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Ao sair do título, as notas que apontavam para a renomeada passam para o título novo, cada uma gravada sobre a versão lida. Edição de outra pessoa não é sobrescrita: vira conflito para ela decidir, e a gravação recusada fica em um aviso com Atualizar links. Não troca para título vazio, com colchetes ou de nota mais antiga (ADR-173). Não publicado: só o site.
<!-- SECTION:FINAL_SUMMARY:END -->
