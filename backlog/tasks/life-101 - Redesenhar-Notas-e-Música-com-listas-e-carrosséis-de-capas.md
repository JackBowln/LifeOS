---
id: LIFE-101
title: Redesenhar Notas e Música com listas e carrosséis de capas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:15Z'
updated_date: '2026-12-25T23:00:45Z'
field_updated_at:
  status: '2026-12-25T23:00:45.870Z'
  assignee: '2026-12-25T22:18:15.103Z'
  content: '2026-12-25T23:00:45.870Z'
labels:
  - pedido
  - design
milestone: m-1
dependencies:
  - LIFE-96
  - LIFE-97
  - LIFE-98
  - LIFE-99
priority: medium
type: enhancement
ordinal: 101000
workflow_history:
  - at: '2026-12-24T12:56:15Z'
    status: To Do
  - at: '2026-12-25T22:18:15Z'
    from: To Do
    status: In Progress
  - at: '2026-12-25T23:00:45Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Notas abre na lista e mostra a nota em tela cheia no celular. Música ganha um destaque para o que está tocando e carrosséis de capas para recentes e favoritas.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 No celular, Notas abre na lista; tocar em uma nota a abre em tela cheia, com voltar para a lista na mesma posição
- [x] #2 No computador, lista e nota ficam lado a lado, sem formulário vazio aberto quando nenhuma nota foi escolhida
- [x] #3 Nenhum texto digitado se perde ao voltar, trocar de nota ou recarregar
- [x] #4 Em Música, a faixa atual do Spotify aparece em destaque com capa, artista e controle
- [x] #5 Recentes e favoritas aparecem em carrosséis, com nome e artista visíveis e um símbolo quando não há capa
- [x] #6 Capas do Spotify aparecem inteiras, sem corte nem texto por cima, com link para o Spotify
- [x] #7 Sem Spotify conectado, a página começa por Minhas músicas e a conexão ocupa só um cartão
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Notas: lista e nota separadas no celular e lado a lado no computador, com a nota no endereço. Música: destaque, Recentes e Favoritas em carrosséis, contas em um cartão só (ADR-136). Desvio: editar a música continua na página dela; só criar virou folha. Inclui duas correções: criação de nota repetida após resposta perdida não vira conflito, e os minutos estimados de uma tarefa nova (LIFE-100) não somem quando os dados carregam. Verificado: pnpm check; E2E completo em desktop e celular, com Casa e carregamento da Música repetidos isolados; Notas e Música em Firefox e WebKit. Não verificado: celular real e conta real do Spotify. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
