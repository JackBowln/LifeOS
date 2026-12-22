---
id: LIFE-9
title: Reordenar cartões e refinar as animações do Kanban
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.251Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Arrastar entre colunas e desfazer já existem (ADR-061, ADR-079). Falta a ordem dentro da coluna.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A ordem dentro da coluna é salva sem regravar o quadro inteiro
- [ ] #2 É possível reordenar por toque, teclado e menu
- [ ] #3 O arrasto mostra a prévia do destino com transição curta e respeita movimento reduzido
- [ ] #4 Se a gravação falhar, o cartão volta ao lugar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
