---
id: LIFE-56
title: Corrigir o teste de duas abas no Firefox
status: To Do
assignee: []
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.996Z'
labels:
  - qualidade
milestone: m-2
dependencies: []
references:
  - docs/DECISIONS.md
priority: low
type: bug
ordinal: 60000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
notas-protecao.spec.ts está pulado só no Firefox (ADR-082).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O teste passa no Firefox no CI sem ser pulado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
