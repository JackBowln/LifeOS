---
id: LIFE-25
title: Pesquisar todo o conteúdo pela paleta de comandos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T11:17:50Z'
field_updated_at:
  status: '2026-12-23T11:17:50.454Z'
  assignee: '2026-12-23T00:31:08.247Z'
  content: '2026-12-23T11:17:50.454Z'
labels:
  - busca
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 28000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T00:31:08Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T11:17:50Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A paleta encontra notas, tarefas, arquivos, documentos e itens, com filtros
- [x] #2 O acesso é conferido para cada resultado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Ctrl/Cmd+K acha notas, tarefas, arquivos, documentos e itens do espaço ativo, com filtro por tipo, e abre o registro na tela dele (ADR-111). As regras do Firestore decidem cada leitura e a tela confere espaço, conta e estado. Verificado: pnpm check, 332 E2E em desktop e celular, 165 no WebKit local. Não verificado: Firefox e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
