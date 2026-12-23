---
id: LIFE-32
title: Versionar currículos ligados às candidaturas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-23T15:12:06Z'
field_updated_at:
  status: '2026-12-23T15:12:06.021Z'
  assignee: '2026-12-23T14:50:55.183Z'
  content: '2026-12-23T15:12:06.021Z'
labels:
  - carreira
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 35000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T14:50:55Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T15:12:06Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A candidatura mostra qual versão do currículo foi usada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Carreira ganhou versões de currículo com nome, número, link e o que mudou. Versão salva não muda (as regras impedem) e pode ser arquivada. A candidatura escolhe uma versão e mostra qual foi usada, mesmo arquivada (ADR-118). O arquivo não é guardado, só o link. Verificado: pnpm check, 164 testes de regras, E2E em desktop, celular e WebKit. Nos E2E completos, 353 passaram e 1 falhou no teste de contas conectadas (LIFE-5): era corrida do próprio teste, corrigida em integracoes.spec.ts. Não verificado: Firefox, celular real e produção. Exige publicar as regras antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
