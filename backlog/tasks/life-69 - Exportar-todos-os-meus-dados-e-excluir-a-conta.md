---
id: LIFE-69
title: Exportar todos os meus dados e excluir a conta
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:47:25Z'
updated_date: '2027-01-02T03:38:21Z'
field_updated_at:
  status: '2027-01-02T03:38:21.969Z'
  assignee: '2027-01-02T03:28:03.695Z'
  content: '2027-01-02T03:38:21.969Z'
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
  - at: '2027-01-02T03:28:03Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T03:38:21Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Hoje só coleções podem ser exportadas e não há como encerrar a conta pelo app. Quem é dono de espaço compartilhado precisa antes transferir ou excluir o espaço (LIFE-51).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível baixar um arquivo com os dados pessoais e dos espaços autorizados, com lista do que foi incluído
- [x] #2 A exclusão exige novo login e confirmação explícita, e oferece a exportação antes
- [x] #3 A exclusão remove dados, anexos, conexões e a conta de acesso, sem apagar dados de outras pessoas
- [x] #4 Testes no emulador provam que nada da conta excluída continua acessível
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Em Configurações, Conta: baixar um .zip com registros, anexos e lista do conteúdo, e excluir a conta com novo login e o e-mail digitado. Dono de espaço compartilhado é recusado antes de apagar. Teste no emulador compara o banco inteiro antes e depois; E2E em desktop e celular. Não testado: confirmação pelo Google e revogação no Google e no GitHub com conta real. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
