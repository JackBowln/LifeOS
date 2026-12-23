---
id: LIFE-33
title: Criar módulo de estudos, faculdade e carta de condução
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-23T15:42:57Z'
field_updated_at:
  status: '2026-12-23T15:42:57.963Z'
  assignee: '2026-12-23T15:30:11.891Z'
  content: '2026-12-23T15:42:57.963Z'
labels:
  - evolucao
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 36000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T15:30:11Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T15:42:57Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível registrar cursos, prazos e progresso
- [x] #2 A carta de condução tem acompanhamento próprio
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Página Estudos com cursos, faculdade e carta de condução: etapas, prazos em aberto e progresso calculado. A carta soma aulas teóricas e práticas em relação à meta informada e mostra a situação dos exames, com reprovações (ADR-119). Verificado: pnpm check, 166 testes de regras, E2E completos com 358 em desktop e celular e 179 no WebKit, sem falhas. Não verificado: Firefox, celular real e produção. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
