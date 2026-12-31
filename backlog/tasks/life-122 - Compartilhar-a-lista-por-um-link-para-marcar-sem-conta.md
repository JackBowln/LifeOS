---
id: LIFE-122
title: Compartilhar a lista por um link para marcar sem conta
status: To Do
assignee: []
created_date: '2026-12-31T02:28:56Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies:
  - LIFE-120
  - LIFE-121
priority: medium
type: feature
ordinal: 122000
workflow_history:
  - at: '2026-12-31T02:28:56Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoje só quem tem conta e participa da casa marca itens da lista. Um link permite ver e marcar uma única lista no navegador, sem conta, até a compra ser concluída ou por no máximo 7 dias, e pode ser desligado antes. Publicar as funções depende de autorização. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Quem edita a lista gera um link e o envia pelo menu de compartilhar
- [ ] #2 Sem conta, quem abre o link vê nome, itens e quantidades daquela lista e nada mais
- [ ] #3 Marcar ou desmarcar pelo link aparece no app dos moradores, e o contrário aparece na página em até 15 segundos
- [ ] #4 Pelo link não é possível adicionar, editar ou remover itens, nem acessar outra lista
- [ ] #5 O link para de funcionar ao concluir a compra, após 7 dias ou ao ser desligado
- [ ] #6 Se quem criou o link perde a permissão de editar, o link para de funcionar
- [ ] #7 Link inválido, vencido ou desligado mostra a mesma mensagem, sem revelar o motivo
- [ ] #8 Leitor não gera nem desliga link
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
