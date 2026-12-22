---
id: LIFE-6
title: Mostrar capas e foto do artista em toda a Música
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T18:52:25Z'
field_updated_at:
  status: '2026-12-22T18:52:25.112Z'
  assignee: '2026-12-22T18:48:40.327Z'
  content: '2026-12-22T18:52:25.112Z'
labels:
  - pedido
  - musica
milestone: m-1
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/music/MusicPage.vue
modified_files:
  - apps/web/e2e/fixtures.ts
  - apps/web/e2e/integracoes.spec.ts
  - apps/web/e2e/musica.spec.ts
  - apps/web/src/core/music/music.logic.test.ts
  - apps/web/src/core/music/music.logic.ts
  - apps/web/src/modules/music/MusicPage.vue
  - apps/web/src/modules/today/TodayPage.vue
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - functions/src/endpoints/integrations.ts
  - functions/src/integrations/listenbrainz.test.ts
  - functions/src/integrations/listenbrainz.ts
  - functions/src/integrations/service.test.ts
  - functions/src/integrations/service.ts
  - functions/src/integrations/spotify.ts
  - packages/contracts/src/integrations.ts
  - apps/web/src/shared/ui/CoverImage.vue
  - apps/web/src/shared/ui/SpotifyIcon.vue
priority: medium
type: feature
ordinal: 6000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T18:48:40Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T18:52:25Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A capa já aparece no destaque do Spotify. Faltam a lista de recentes, o histórico e a foto do artista.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cada faixa recente mostra a capa quando a origem fornece imagem
- [x] #2 A foto do artista aparece quando os termos da origem permitem
- [x] #3 Sem imagem, há alternativa acessível
- [x] #4 A origem dos dados (Spotify ou ListenBrainz) fica identificada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Capas nos recentes do Spotify, no histórico e nas faixas mais tocadas do ListenBrainz (Cover Art Archive). Foto do artista principal na faixa atual do Spotify. Sem imagem ou com imagem quebrada, símbolo com nome acessível. Origem identificada, com marca e links do Spotify também no Hoje (ADR-090). Verificado: lint, formatação, tipos, build, unitários (funções 123, contratos 144, web 372), regras 129, E2E 247 em desktop e celular. Não verificado com a conta real do Spotify. Exige publicar as funções.
<!-- SECTION:FINAL_SUMMARY:END -->
