---
id: LIFE-31
title: Reagendar e arquivar entrevistas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T14:30:44Z'
field_updated_at:
  status: '2026-12-23T14:30:44.215Z'
  assignee: '2026-12-23T14:20:06.263Z'
  content: '2026-12-23T14:30:44.215Z'
labels:
  - carreira
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 34000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T14:20:06Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T14:30:44Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Reagendar e arquivar preservam o histórico
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reagendar muda o horário e guarda o anterior na entrevista; as regras recusam mudar sem guardar. Arquivar e reativar mantêm situação, notas e horários. Entrevistas com desfecho, que sumiam da tela, aparecem em Anteriores (ADR-117). Verificado: pnpm check, 161 testes de regras, E2E de entrevistas em desktop, celular e WebKit. Nos E2E completos, 351 passaram e 1 falhou no Discogs (LIFE-28), que passou em 80 de 80 repetições. Não verificado: Firefox, celular real e produção. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
