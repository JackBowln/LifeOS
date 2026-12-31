---
id: LIFE-120
title: Criar listas de compras rápidas, que funcionam sem internet e saem em texto
status: Done
assignee: []
created_date: '2026-12-31T02:28:56Z'
updated_date: '2026-12-31T10:59:06Z'
field_updated_at:
  status: '2026-12-31T09:24:29.897Z'
  content: '2026-12-31T10:59:06.673Z'
labels:
  - pedido
  - casa
milestone: m-0
dependencies: []
priority: high
type: feature
ordinal: 120000
workflow_history:
  - at: '2026-12-31T02:28:56Z'
    status: To Do
  - at: '2026-12-31T09:09:44Z'
    from: To Do
    status: In Progress
  - at: '2026-12-31T09:24:29Z'
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
  - at: '2026-12-31T09:24:29Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Montar a lista de compras da Casa é lento, porque o app espera cada item ser gravado antes de aceitar o próximo, e nada funciona sem internet. A Casa passa a ter várias listas com nome, com adição e marcação imediatas, fila sem internet e envio em texto pelo menu de compartilhar. Publicar as regras do Firestore depende de autorização. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 É possível criar, renomear e remover listas, e remover oferece Desfazer
- [x] #2 Os itens que já existiam aparecem na lista Compras, sem perda
- [x] #3 Ao adicionar, o item aparece antes da resposta do servidor, e o campo fica vazio e com foco para o próximo
- [x] #4 Tocar na linha marca ou desmarca o item, e o topo mostra quantos foram comprados
- [x] #5 Sem internet, com o app aberto, adicionar e marcar funcionam, e tudo chega à conta quando a conexão volta, sem duplicar
- [x] #6 Se duas pessoas marcam o mesmo item, vale a última marcação, sem tela de conflito
- [x] #7 Compartilhar envia nome, itens e quantidades em texto; sem esse menu no aparelho, o texto é copiado, com aviso
- [x] #8 Se a gravação for recusada, o item sai da lista e um aviso diz qual foi
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Publicado em produção em 2026-12-31, na versão 196b11e (regras do Firestore, função saveCasaPurchase e site). Falta testar em aparelho físico.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Várias listas de compras com adição imediata, marcação na linha inteira, uso sem internet e envio em texto. Toda mudança da lista passa pela fila, e vale a última marcação (ADR-152). Verificado com lint, formatação, tipos, testes unitários, regras, build e a suíte E2E completa em desktop e celular emulado. Não publicado: as regras do Firestore vão antes do site. Não testado em aparelho físico.
<!-- SECTION:FINAL_SUMMARY:END -->
