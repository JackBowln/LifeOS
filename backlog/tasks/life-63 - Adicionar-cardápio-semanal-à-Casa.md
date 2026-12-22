---
id: LIFE-63
title: Adicionar cardápio semanal à Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T22:25:43Z'
field_updated_at:
  status: '2026-12-22T22:25:43.854Z'
  assignee: '2026-12-22T22:16:32.312Z'
  content: '2026-12-22T22:25:43.854Z'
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
  - at: '2026-12-22T22:16:32Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T22:25:43Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O reenvio usa o Resend, com chave no Secret Manager.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível cadastrar e editar o cardápio da semana e ver o histórico
- [x] #2 O cardápio sugere itens para a lista, sem duplicar e só após revisão
- [x] #3 O reenvio por e-mail exige confirmação
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Aba Cardápio com a semana, semanas salvas, ingredientes para a lista após revisão e envio por e-mail com confirmação (função nova sendCasaMenu). ADR-101. Não publicado, e nenhum e-mail real foi enviado. Para entregar a outras pessoas, falta verificar um domínio no Resend e definir MAIL_FROM. Fora: LIFE-82, LIFE-83 e LIFE-84.
<!-- SECTION:FINAL_SUMMARY:END -->
