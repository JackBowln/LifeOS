---
id: LIFE-122
title: Compartilhar a lista por um link para marcar sem conta
status: Done
assignee: []
created_date: '2026-12-31T02:28:56Z'
updated_date: '2026-12-31T13:51:32Z'
field_updated_at:
  status: '2026-12-31T13:51:32.476Z'
  content: '2026-12-31T13:51:32.477Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies:
  - LIFE-120
  - LIFE-121
documentation:
  - docs/DECISIONS.md
priority: medium
type: feature
ordinal: 122000
workflow_history:
  - at: '2026-12-31T02:28:56Z'
    status: To Do
  - at: '2026-12-31T13:30:58Z'
    from: To Do
    status: In Progress
  - at: '2026-12-31T13:51:32Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoje só quem tem conta e participa da casa marca itens da lista. Um link permite ver e marcar uma única lista no navegador, sem conta, até a compra ser concluída ou por no máximo 7 dias, e pode ser desligado antes. Publicar as funções depende de autorização. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Quem edita a lista gera um link e o envia pelo menu de compartilhar
- [x] #2 Sem conta, quem abre o link vê nome, itens e quantidades daquela lista e nada mais
- [x] #3 Marcar ou desmarcar pelo link aparece no app dos moradores, e o contrário aparece na página em até 15 segundos
- [x] #4 Pelo link não é possível adicionar, editar ou remover itens, nem acessar outra lista
- [x] #5 O link para de funcionar ao concluir a compra, após 7 dias ou ao ser desligado
- [x] #6 Se quem criou o link perde a permissão de editar, o link para de funcionar
- [x] #7 Link inválido, vencido ou desligado mostra a mesma mensagem, sem revelar o motivo
- [x] #8 Leitor não gera nem desliga link
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Em Compartilhar, Enviar link gera um endereço para ver e marcar uma lista de compras sem conta, até concluir a compra ou por no máximo 7 dias, com opção de desligar (ADR-154). Verificado com lint, formatação, tipos, testes unitários, regras, build e E2E completo em desktop e celular emulado; os E2E da Casa foram repetidos três vezes após o último ajuste. Não publicado: as cinco funções novas e a saveCasaPurchase vão antes do site. Não testado em aparelho físico nem no navegador interno do WhatsApp.
<!-- SECTION:FINAL_SUMMARY:END -->
