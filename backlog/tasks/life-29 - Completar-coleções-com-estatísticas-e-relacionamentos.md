---
id: LIFE-29
title: Completar coleções com estatísticas e relacionamentos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T13:24:46Z'
field_updated_at:
  status: '2026-12-23T13:24:46.552Z'
  assignee: '2026-12-23T13:03:04.139Z'
  content: '2026-12-23T13:24:46.552Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP.md
priority: low
type: feature
ordinal: 32000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T13:03:04Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T13:24:46Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A coleção mostra estatísticas
- [x] #2 Itens podem se relacionar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Visão Estatísticas em Coleções: soma, média, menor e maior dos números, datas extremas e contagem de listas e sim/não, conforme a busca e os filtros. Itens do mesmo espaço podem ser relacionados; a ligação aparece nos dois e pode ser desfeita de qualquer lado (ADR-115). Verificado: pnpm check, 158 testes de regras, 344 E2E em desktop e celular e 172 no WebKit. O teste de histórico de notas falhava às vezes por apertar um botão ainda desabilitado: corrigido no auxiliar dos testes e repetido 200 vezes. Não verificado: Firefox, celular real e produção. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
