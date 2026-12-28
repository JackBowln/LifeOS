---
id: LIFE-41
title: Vincular registros entre módulos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-27T22:25:28Z'
field_updated_at:
  status: '2026-12-27T22:25:28.636Z'
  content: '2026-12-27T22:25:28.636Z'
  assignee: '2026-12-27T22:25:28.636Z'
labels:
  - planejamento
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 44000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-27T22:15:19Z'
    from: To Do
    status: In Progress
  - at: '2026-12-27T22:25:28Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O vínculo pode ser aberto nos dois sentidos
- [x] #2 O acesso é conferido nas duas pontas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Seção Vínculos em tarefas, projetos, notas, itens de coleção, viagens e mapas mentais, com um documento por par em workspaces/{id}/recordLinks e as duas pontas conferidas nas regras (ADR-141). Etapas do pnpm check passam; E2E de vínculos em Chromium desktop e celular, Firefox e WebKit. Na suíte completa, 451 passaram e 2 de anexos falharam; os dois arquivos passaram ao repetir três vezes. Documentos pessoais ficaram para a LIFE-110. Não publicado: exige as regras do Firestore antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
