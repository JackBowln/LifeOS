---
id: LIFE-69
title: Exportar todos os meus dados e excluir a conta
status: To Do
assignee: []
created_date: '2026-12-22T16:47:25Z'
labels:
  - pedido
  - seguranca
milestone: m-2
dependencies:
  - LIFE-51
references:
  - LifeOS_Prompt_Mestre.md
priority: low
type: feature
ordinal: 69000
workflow_history:
  - at: '2026-12-22T16:47:25Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Hoje só coleções podem ser exportadas e não há como encerrar a conta pelo app. Quem é dono de espaço compartilhado precisa antes transferir ou excluir o espaço (LIFE-51).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 É possível baixar um arquivo com os dados pessoais e dos espaços autorizados, com lista do que foi incluído
- [ ] #2 A exclusão exige novo login e confirmação explícita, e oferece a exportação antes
- [ ] #3 A exclusão remove dados, anexos, conexões e a conta de acesso, sem apagar dados de outras pessoas
- [ ] #4 Testes no emulador provam que nada da conta excluída continua acessível
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
