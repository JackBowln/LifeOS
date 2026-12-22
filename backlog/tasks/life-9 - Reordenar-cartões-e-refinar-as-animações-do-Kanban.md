---
id: LIFE-9
title: Reordenar cartões e refinar as animações do Kanban
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T20:23:48Z'
field_updated_at:
  status: '2026-12-22T20:23:48.056Z'
  assignee: '2026-12-22T20:12:17.307Z'
  content: '2026-12-22T20:23:48.056Z'
labels:
  - pedido
  - kanban
milestone: m-1
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/tasks/board-drag.ts
priority: medium
type: feature
ordinal: 9000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T20:12:17Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T20:23:48Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Arrastar entre colunas e desfazer já existem (ADR-061, ADR-079). Falta a ordem dentro da coluna.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A ordem dentro da coluna é salva sem regravar o quadro inteiro
- [x] #2 É possível reordenar por toque, teclado e menu
- [x] #3 O arrasto mostra a prévia do destino com transição curta e respeita movimento reduzido
- [x] #4 Se a gravação falhar, o cartão volta ao lugar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Posição manual por cartão (ADR-094): mouse, toque, teclado e menu, com prévia, desfazer e gravação só do necessário. Verificado: lint, tipos, unitários, build, 138 testes de regras e E2E em desktop e celular, incluindo falha de gravação e movimento reduzido. Não verificado: celular físico e produção, com regras ainda não publicadas.
<!-- SECTION:FINAL_SUMMARY:END -->
