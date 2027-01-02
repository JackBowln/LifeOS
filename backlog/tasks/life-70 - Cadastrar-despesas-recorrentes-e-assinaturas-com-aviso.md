---
id: LIFE-70
title: Cadastrar despesas recorrentes e assinaturas com aviso
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:47:26Z'
updated_date: '2027-01-02T03:49:19Z'
field_updated_at:
  status: '2027-01-02T03:49:19.780Z'
  assignee: '2027-01-02T03:38:22.242Z'
  content: '2027-01-02T03:49:19.780Z'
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
  - at: '2027-01-02T03:38:22Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T03:49:19Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Finanças só aceita lançamentos avulsos, então contas fixas precisam ser digitadas todo mês. Exige contrato e regras novas; publicar as regras depende de autorização.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível criar, editar, pausar e encerrar uma despesa recorrente
- [x] #2 O aviso de vencimento aparece na central e pode ser desativado
- [x] #3 O lançamento do período só é gravado após confirmação e nunca duplica
- [x] #4 Nenhum pagamento é feito pelo app
- [x] #5 Testes de regras cobrem o novo registro
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Em Finanças, contas fixas e assinaturas: criar, editar, registrar com confirmação, pular, pausar, retomar e encerrar. Aviso na central, que pode ser desligado, sem mostrar valores. Um lançamento por mês de vencimento, gravado junto com o avanço da data. Regras novas com testes, ainda não publicadas: dependem de autorização e vão antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
