---
id: LIFE-38
title: Adicionar orçamentos e gráficos às finanças pessoais
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-24T09:14:55Z'
field_updated_at:
  status: '2026-12-24T09:14:55.967Z'
  assignee: '2026-12-24T09:05:10.419Z'
  content: '2026-12-24T09:14:55.967Z'
labels:
  - financas
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP.md
priority: low
type: feature
ordinal: 41000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-24T09:05:10Z'
    from: To Do
    status: In Progress
  - at: '2026-12-24T09:14:55Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Há orçamento por categoria com alerta
- [x] #2 Os gráficos são acessíveis
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Limite mensal por categoria em users/{uid}/financeBudgets, com aviso a 80% e ao passar, em Finanças e na central de avisos (sem valores). Gráficos de despesas por categoria e dos últimos 6 meses, com o valor escrito. Maiúsculas e acentos não separam categorias. ADR-126. Verificado: lint, formato, tipos, unitários, build, 175 regras, suíte E2E completa, Finanças no WebKit e axe sem violações. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
