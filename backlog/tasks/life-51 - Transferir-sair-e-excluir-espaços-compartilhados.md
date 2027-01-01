---
id: LIFE-51
title: Transferir, sair e excluir espaços compartilhados
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2027-01-01T13:14:43Z'
field_updated_at:
  status: '2027-01-01T12:09:41.445Z'
  assignee: '2027-01-01T12:00:05.865Z'
  content: '2027-01-01T13:14:43.534Z'
labels:
  - espacos
milestone: m-2
dependencies: []
references:
  - docs/DECISIONS.md
priority: low
type: feature
ordinal: 55000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2027-01-01T11:58:22Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T12:09:41Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Limites conhecidos do ADR-021.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O dono pode transferir a propriedade e sair
- [x] #2 A exclusão exige confirmação
- [x] #3 Convites pendentes aparecem em lista
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Contratos e serviço: transferSpace, deleteSpace, listSpaceInvites, só para o dono.
2. Exclusão: tira membros e convites, apaga dados, anexos, links públicos e índice do assistente, e por último o dono; pode ser repetida.
3. Tela de Espaços: convites pendentes com Revogar, Tornar dono, Excluir com o nome digitado.
4. Testes unitários, no emulador e E2E; ADR-158.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Em Espaços, o dono vê e revoga convites pendentes, passa a propriedade a um membro e então pode sair, ou exclui o espaço para todos digitando o nome (ADR-158). A exclusão alcança anexos, links públicos da lista e índice do assistente, e pode ser repetida se falhar no meio. Verificado: 560 E2E em desktop e celular, 235 de regras e emulador, unitários e build. Publicado em 2027-01-01, na versão 4e8f98e: funções transferSpace, deleteSpace e listSpaceInvites (recusam quem não entrou) e site. Não testado em produção com uma conta real. Fora: lixeira e exportação do espaço.
<!-- SECTION:FINAL_SUMMARY:END -->
