---
id: LIFE-61
title: Refazer a conexão do Spotify e validar com a conta real
status: To Do
assignee:
  - '@dono'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T18:03:25Z'
field_updated_at:
  content: '2026-12-22T18:03:25.874Z'
labels:
  - acao-do-dono
  - musica
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: high
type: task
ordinal: 64000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Conexões anteriores ao ADR-062 não liberam a faixa atual. Antes, é preciso publicar as funções: em 2026-12-22, spotifyPlayback, spotifyRecent, spotifyControl e disconnectIntegration não estavam no projeto real. O Claude pode publicar após autorização explícita.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A faixa atual, os recentes e os controles funcionam com a conta do dono
<!-- AC:END -->
