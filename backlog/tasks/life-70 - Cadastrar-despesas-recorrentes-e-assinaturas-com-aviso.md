---
id: LIFE-70
title: Cadastrar despesas recorrentes e assinaturas com aviso
status: To Do
assignee: []
created_date: '2026-12-22T16:47:26Z'
labels:
  - pedido
  - financas
milestone: m-2
dependencies: []
references:
  - LifeOS_Prompt_Mestre.md
  - packages/contracts/src/finance.ts
  - apps/web/src/core/automations/alert-rules.ts
priority: low
type: feature
ordinal: 70000
workflow_history:
  - at: '2026-12-22T16:47:26Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Finanças só aceita lançamentos avulsos, então contas fixas precisam ser digitadas todo mês. Exige contrato e regras novas; publicar as regras depende de autorização.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 É possível criar, editar, pausar e encerrar uma despesa recorrente
- [ ] #2 O aviso de vencimento aparece na central e pode ser desativado
- [ ] #3 O lançamento do período só é gravado após confirmação e nunca duplica
- [ ] #4 Nenhum pagamento é feito pelo app
- [ ] #5 Testes de regras cobrem o novo registro
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
