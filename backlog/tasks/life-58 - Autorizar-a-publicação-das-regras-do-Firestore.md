---
id: LIFE-58
title: Autorizar a publicação das regras do Firestore
status: To Do
assignee:
  - '@dono'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T16:33:20Z'
field_updated_at:
  content: '2026-12-22T16:33:20.412Z'
labels:
  - acao-do-dono
  - casa
milestone: m-0
dependencies: []
references:
  - docs/DECISIONS.md
  - firestore.rules
priority: high
type: task
ordinal: 62000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Segundo o ADR-084, sem as regras a Casa recusa pessoas e lista em produção. O Claude pode publicar após autorização explícita. Os novos blocos do Hoje (LIFE-3) exigem outra publicação depois.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O dono autorizou a publicação
- [ ] #2 Regras e hosting foram publicados e a Casa grava em produção
<!-- AC:END -->
