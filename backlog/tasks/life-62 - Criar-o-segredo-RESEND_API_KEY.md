---
id: LIFE-62
title: Criar o segredo RESEND_API_KEY
status: Done
assignee:
  - '@dono'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T22:25:43Z'
field_updated_at:
  content: '2026-12-22T22:25:43.790Z'
  status: '2026-12-22T22:25:43.790Z'
labels:
  - acao-do-dono
  - casa
milestone: m-1
dependencies: []
references:
  - docs/CASA_PARIDADE.md
priority: medium
type: task
ordinal: 65000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
  - at: '2026-12-22T22:25:43Z'
    from: To Do
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Criar no próprio terminal com firebase functions:secrets:set RESEND_API_KEY. Nunca colar a chave no chat.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O segredo existe no Secret Manager
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O segredo existe no Secret Manager do projeto real, com versão ativa. Conferido em 2026-12-22 sem ler o valor. A chave ainda não foi testada com um envio.
<!-- SECTION:FINAL_SUMMARY:END -->
