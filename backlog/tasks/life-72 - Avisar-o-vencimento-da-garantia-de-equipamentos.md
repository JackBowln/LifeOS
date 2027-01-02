---
id: LIFE-72
title: Avisar o vencimento da garantia de equipamentos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:47:26Z'
updated_date: '2027-01-02T04:03:08Z'
field_updated_at:
  status: '2027-01-02T04:03:08.213Z'
  assignee: '2027-01-02T03:55:40.307Z'
  content: '2027-01-02T04:03:08.213Z'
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
  - at: '2027-01-02T03:55:40Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:03:08Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Itens de coleção aceitam datas, mas só os Documentos geram aviso de vencimento.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um item de coleção pode ter garantia com vencimento e recibo anexado
- [x] #2 O aviso aparece na central antes do vencimento, com antecedência configurável, e abre o item
- [x] #3 O aviso pode ser desativado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Item de coleção aceita garantia com vencimento, antecedência do aviso e recibos em foto ou PDF. A central avisa antes de vencer, abre o item, e o aviso pode ser desligado por item ou por regra. A limpeza de arquivos conhece os recibos. Limites: garantia de item sem coleção só se edita depois de movê-lo; a exportação da coleção não leva a garantia. Não publicado: regras e funções vão antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
