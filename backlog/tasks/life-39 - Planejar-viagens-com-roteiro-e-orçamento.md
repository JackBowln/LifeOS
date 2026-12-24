---
id: LIFE-39
title: Planejar viagens com roteiro e orçamento
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-24T09:27:31Z'
field_updated_at:
  status: '2026-12-24T09:27:31.145Z'
  assignee: '2026-12-24T09:18:17.475Z'
  content: '2026-12-24T09:27:31.145Z'
labels:
  - planejamento
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 42000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-24T09:18:17Z'
    from: To Do
    status: In Progress
  - at: '2026-12-24T09:27:31Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A viagem reúne roteiro, datas, locais e orçamento
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Viagens do espaço ativo (workspaces/{id}/trips e tripItems) com datas, destino, roteiro por dia com hora e local, custos previstos e orçamento na moeda da viagem, com aviso a 80% e ao passar. ADR-127. Verificado: lint, formato, tipos, unitários, build, 178 regras, suíte E2E completa, Viagens no WebKit e axe sem violações. O uso por duas pessoas num espaço compartilhado foi coberto só pelos testes de regras. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
