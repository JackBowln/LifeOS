---
id: LIFE-30
title: Adicionar busca, texto e anotações ao leitor de PDF
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T13:44:39Z'
field_updated_at:
  status: '2026-12-23T13:44:39.344Z'
  assignee: '2026-12-23T13:25:46.033Z'
  content: '2026-12-23T13:44:39.344Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP.md
priority: low
type: feature
ordinal: 33000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T13:25:46Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T13:44:39Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível buscar e selecionar texto
- [x] #2 As anotações persistem ao reabrir
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Leitor de PDF com busca no arquivo inteiro, texto selecionável e anotações privadas por trecho ou por página, com editar, excluir e desfazer (ADR-116). Guardadas em users/{uid}/pdfAnnotations. Verificado: pnpm check, 160 testes de regras, E2E novos em desktop, celular e WebKit, inclusive página girada (80 repetições no WebKit). Nos E2E completos, 349 passaram e 1 falhou: despesas do Hoje, defeito anterior registrado na LIFE-89. Não verificado: Firefox, toque em celular real, PDFs grandes e produção. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
