---
id: LIFE-17
title: Adicionar histórico de versões às notas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T23:14:06Z'
field_updated_at:
  status: '2026-12-22T23:14:06.883Z'
  assignee: '2026-12-22T23:07:29.830Z'
  content: '2026-12-22T23:14:06.883Z'
labels:
  - notas
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 20000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T23:07:29Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T23:14:06Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível ver e restaurar versões anteriores
- [x] #2 Testes de regras cobrem o histórico
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Versões anteriores em notes/{id}/history (ADR-104): uma por janela de 10 minutos de edição ou quando outra pessoa edita, sempre a do texto trocado ao restaurar. Regras só aceitam cópia fiel e negam alterar ou apagar. A limpeza de anexos conta as imagens citadas nas versões. Verificado: lint, tipos, unitários, build, regras 155, E2E 308 (2 pulados) em desktop e celular, backup 2. Não verificado: Firefox, Safari, tela do leitor, produção. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
