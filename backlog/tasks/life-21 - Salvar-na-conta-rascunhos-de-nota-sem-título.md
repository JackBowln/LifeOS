---
id: LIFE-21
title: Salvar na conta rascunhos de nota sem título
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-22T23:59:27Z'
field_updated_at:
  status: '2026-12-22T23:59:27.440Z'
  assignee: '2026-12-22T23:54:25.445Z'
  content: '2026-12-22T23:59:27.440Z'
labels:
  - notas
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 24000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-22T23:54:25Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T23:59:27Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoje o rascunho sem título fica só no dispositivo. Exige mudar contrato e regras.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um rascunho sem título aparece em outro dispositivo
- [x] #2 Testes de regras cobrem o título vazio
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Nota com texto e sem título é salva na conta e aparece nos outros dispositivos; na lista, o nome é o começo do texto (ADR-108). Contrato e regras recusam nota sem título e sem texto. Verificado: lint, tipos, unitários, build, regras 156, E2E 316 (2 pulados) em desktop e celular, com segunda sessão da mesma conta. Não verificado: Firefox, Safari, produção. Não publicado: exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
