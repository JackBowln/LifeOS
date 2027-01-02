---
id: LIFE-57
title: Escrever guia de deploy, reversão e custos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2027-01-02T03:07:03Z'
field_updated_at:
  content: '2027-01-02T03:07:03.676Z'
  status: '2027-01-02T03:07:03.676Z'
  assignee: '2027-01-02T03:07:03.676Z'
labels:
  - qualidade
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 61000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
  - at: '2027-01-02T03:07:03Z'
    from: To Do
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O guia cobre deploy, rollback, custos e limitações
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
docs/DEPLOY.md cobre publicação (ordem, comandos, opções do build), conferência, reversão do site, das funções, das regras e dos dados, custos com fonte oficial consultada em 2027-01-02 e limitações. README e INTEGRATIONS apontam para ele, e duas notas desatualizadas foram corrigidas. Verificado: a reversão pela pasta separada compila funções e site. Não ensaiado: publicar a partir dela e reverter pelo console. Sem tela, então o E2E não se aplica.
<!-- SECTION:FINAL_SUMMARY:END -->
