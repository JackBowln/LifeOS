---
id: LIFE-76
title: Tocar e mostrar cifras, partituras e letras das músicas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T19:15:21Z'
updated_date: '2026-12-22T19:56:53Z'
field_updated_at:
  status: '2026-12-22T19:56:53.045Z'
  assignee: '2026-12-22T19:44:51.995Z'
  content: '2026-12-22T19:56:53.045Z'
labels:
  - musica
milestone: m-1
dependencies: []
modified_files:
  - apps/web/e2e/musica.spec.ts
  - apps/web/src/app/router.ts
  - apps/web/src/core/integrations/integrations.api.ts
  - apps/web/src/core/integrations/status.test.ts
  - apps/web/src/core/integrations/status.ts
  - apps/web/src/core/music/music.store.ts
  - apps/web/src/core/organization/organization.repo.ts
  - apps/web/src/modules/music/MusicPage.vue
  - apps/web/src/modules/registry/index.ts
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - docs/INTEGRATIONS.md
  - firebase.json
  - firestore.rules
  - functions/src/integrations/service.test.ts
  - functions/src/integrations/service.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src/integrations.ts
  - tests/rules/organization.test.ts
  - apps/web/src/core/music/chart.logic.test.ts
  - apps/web/src/core/music/chart.logic.ts
  - apps/web/src/core/music/lrclib.test.ts
  - apps/web/src/core/music/lrclib.ts
  - apps/web/src/core/music/songs.logic.ts
  - apps/web/src/core/music/songs.store.ts
  - apps/web/src/modules/music/SongChart.vue
  - apps/web/src/modules/music/SongForm.vue
  - apps/web/src/modules/music/SongLyrics.vue
  - apps/web/src/modules/music/SongPage.vue
  - apps/web/src/modules/music/SongsSection.vue
  - packages/contracts/src/songs.test.ts
  - packages/contracts/src/songs.ts
priority: high
type: feature
ordinal: 76000
workflow_history:
  - at: '2026-12-22T19:15:21Z'
    status: To Do
  - at: '2026-12-22T19:44:51Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T19:56:53Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono: ver cifras, partituras e letras das músicas do repertório e reproduzi-las pelo app, com soluções open source. Pesquisa feita em 2026-12-22 (ver notas); falta o dono aprovar as fontes. A tarefa não deve publicar conteúdo protegido sem licença.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cada música do repertório pode ter cifra, partitura ou letra anexada, com a origem registrada
- [x] #2 A letra ou cifra aparece na tela da música, com alternativa quando não há conteúdo
- [x] #3 A música pode ser reproduzida pela conexão já existente, sem gravar o áudio no app
- [x] #4 A origem e a licença de cada conteúdo ficam visíveis ao lado dele
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Pesquisa de 2026-12-22 (proposta, ainda não aprovada):
- Letras: LRCLIB (servidor MIT, API gratuita sem chave, CORS liberado, letra simples e sincronizada). Teste real com uma música brasileira: 20 resultados, 13 sincronizados. A documentação não informa a licença das letras: buscar sob demanda, mostrar a origem e não gravar nem republicar. Pedir uma por vez, identificar o app e respeitar Retry-After.
- Cifras: nenhuma base aberta de cifras brasileiras encontrada. Usar material digitado ou colado pelo dono, em texto no formato ChordPro. ChordSheetJS é GPL-2.0 e chordproject-parser é AGPL-3.0; o repositório não tem licença, então preferir leitor e transposição próprios e pequenos. Diagramas de acordes: chords-db (MIT).
- Extratores do Cifra Club: não são API oficial; os termos não puderam ser lidos (HTTP 403). Não usar.
- Partituras: OpenSheetMusicDisplay (BSD-3-Clause) para MusicXML; alphaTab (MPL-2.0) para Guitar Pro e tablatura; abcjs (MIT) para ABC. Verovio é LGPL-3.0. Conteúdo livre: OpenScore Lieder (CC0), só música clássica.
- Reprodução: controles do Spotify já existem no código, mas dependem da LIFE-61. O repertório atual é calculado das escutas e não é gravado; anexar cifra exige salvar a música (relação com a LIFE-36).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Música ganhou 'Minhas músicas' (ADR-092): cifra colada pela pessoa, com origem, licença e troca de tom; letra da LRCLIB buscada na hora e não gravada; reprodução da faixa pelo Spotify já conectado. Partituras ficaram na LIFE-78 e o desenho dos acordes na LIFE-79. Verificado: lint, formatação, tipos, unitários (124, 147 e 413), regras 131, build, E2E 263 passaram e 1 pulado, axe nos dois temas e capturas revisadas. A LRCLIB real respondeu ao código do app fora do navegador. Não verificado: reprodução com conta Spotify real (LIFE-61). Exige publicar regras e funções antes do hosting.
<!-- SECTION:FINAL_SUMMARY:END -->
