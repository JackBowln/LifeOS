---
id: LIFE-23
title: Levar o novo design aos demais módulos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T00:09:56Z'
field_updated_at:
  status: '2026-12-23T00:09:46.831Z'
  assignee: '2026-12-23T00:00:35.817Z'
  content: '2026-12-23T00:09:56.312Z'
labels:
  - pedido
  - design
milestone: m-2
dependencies:
  - LIFE-7
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 26000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T00:00:35Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T00:09:46Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Todos os módulos seguem o ADR de design
- [x] #2 O contraste WCAG AA passa nos dois temas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Folha pautada (ADR-091) aplicada a todos os módulos restantes, à página de módulo futuro, à de erro e ao aviso da entrada (ADR-109). Só a apresentação mudou. Teste novo design.spec.ts: 15 telas vazias e 12 áreas com dados, tema claro e escuro, zero violação WCAG AA, nenhuma seção em caixa, nenhuma rolagem lateral. Verificado: lint, tipos, unitários, build, regras 156, E2E 324 (2 pulados) em desktop e celular, capturas revisadas no tema claro. Não verificado: Firefox, Safari, capturas do tema escuro a olho, produção. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
