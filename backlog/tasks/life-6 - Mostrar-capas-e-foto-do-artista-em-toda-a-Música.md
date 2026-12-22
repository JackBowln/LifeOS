---
id: LIFE-6
title: Mostrar capas e foto do artista em toda a Música
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.209Z'
labels:
  - pedido
  - musica
milestone: m-1
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/music/MusicPage.vue
priority: medium
type: feature
ordinal: 6000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A capa já aparece no destaque do Spotify. Faltam a lista de recentes, o histórico e a foto do artista.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Cada faixa recente mostra a capa quando a origem fornece imagem
- [ ] #2 A foto do artista aparece quando os termos da origem permitem
- [ ] #3 Sem imagem, há alternativa acessível
- [ ] #4 A origem dos dados (Spotify ou ListenBrainz) fica identificada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
