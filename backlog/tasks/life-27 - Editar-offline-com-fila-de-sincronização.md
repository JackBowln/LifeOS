---
id: LIFE-27
title: Editar offline com fila de sincronização
status: To Do
assignee: []
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.645Z'
labels:
  - offline
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 30000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Não encontrei cache persistente do Firestore no código.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Edições offline são sincronizadas após reconectar e reiniciar
- [ ] #2 Conflitos são mostrados ao usuário
- [ ] #3 A interface informa o que exige rede
- [ ] #4 O logout apaga o cache da conta
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
