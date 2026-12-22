---
id: LIFE-63
title: Adicionar cardápio semanal à Casa
status: To Do
assignee: []
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.357Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies:
  - LIFE-14
  - LIFE-62
references:
  - docs/CASA_PARIDADE.md
priority: medium
type: feature
ordinal: 16000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O reenvio usa o Resend, com chave no Secret Manager.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 É possível cadastrar e editar o cardápio da semana e ver o histórico
- [ ] #2 O cardápio sugere itens para a lista, sem duplicar e só após revisão
- [ ] #3 O reenvio por e-mail exige confirmação
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
