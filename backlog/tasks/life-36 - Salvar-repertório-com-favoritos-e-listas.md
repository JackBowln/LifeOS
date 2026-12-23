---
id: LIFE-36
title: Salvar repertório com favoritos e listas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-23T21:07:56Z'
field_updated_at:
  status: '2026-12-23T21:07:56.231Z'
  assignee: '2026-12-23T21:01:10.677Z'
  content: '2026-12-23T21:07:56.231Z'
labels:
  - musica
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP.md
priority: low
type: feature
ordinal: 40000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T21:01:10Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T21:07:56Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Também serve como alternativa manual sem conexão.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível salvar músicas em favoritos e listas sem conta conectada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Em Música, cada música guardada pode ser marcada como favorita e entrar em listas com nome livre, sem Spotify nem ListenBrainz conectados. O filtro Mostrar exibe todas, favoritas ou uma lista. Campos opcionais, sem migração (ADR-124). Verificado: lint, formato, tipos, unidade, build, 172 testes de regras, 370 E2E em desktop e celular e E2E de Música no WebKit. Limites: não há renomear a lista inteira nem ordem própria. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
