---
id: LIFE-72
title: Avisar o vencimento da garantia de equipamentos
status: To Do
assignee: []
created_date: '2026-12-22T16:47:26Z'
labels:
  - pedido
  - colecoes
milestone: m-2
dependencies: []
references:
  - LifeOS_Prompt_Mestre.md
  - apps/web/src/core/automations/alert-rules.ts
priority: low
type: feature
ordinal: 72000
workflow_history:
  - at: '2026-12-22T16:47:26Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Itens de coleção aceitam datas, mas só os Documentos geram aviso de vencimento.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Um item de coleção pode ter garantia com vencimento e recibo anexado
- [ ] #2 O aviso aparece na central antes do vencimento, com antecedência configurável, e abre o item
- [ ] #3 O aviso pode ser desativado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
