---
id: LIFE-24
title: Respeitar Retry-After do Spotify e manter cache por usuário
status: To Do
assignee: []
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.607Z'
labels:
  - musica
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - functions/src/integrations/spotify.ts
priority: low
type: feature
ordinal: 27000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A consulta já para quando a tela fica oculta. Não encontrei tratamento de Retry-After no backend.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Após um 429, nenhuma chamada é feita antes do prazo informado
- [ ] #2 Trocar de conta não mostra dados da conta anterior
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
