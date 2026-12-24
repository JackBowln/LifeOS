---
id: LIFE-101
title: Redesenhar Notas e Música com listas e carrosséis de capas
status: To Do
assignee: []
created_date: '2026-12-24T12:56:15Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Notas abre na lista e mostra a nota em tela cheia no celular. Música ganha um destaque para o que está tocando e carrosséis de capas para recentes e favoritas.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 No celular, Notas abre na lista; tocar em uma nota a abre em tela cheia, com voltar para a lista na mesma posição
- [ ] #2 No computador, lista e nota ficam lado a lado, sem formulário vazio aberto quando nenhuma nota foi escolhida
- [ ] #3 Nenhum texto digitado se perde ao voltar, trocar de nota ou recarregar
- [ ] #4 Em Música, a faixa atual do Spotify aparece em destaque com capa, artista e controle
- [ ] #5 Recentes e favoritas aparecem em carrosséis, com nome e artista visíveis e um símbolo quando não há capa
- [ ] #6 Capas do Spotify aparecem inteiras, sem corte nem texto por cima, com link para o Spotify
- [ ] #7 Sem Spotify conectado, a página começa por Minhas músicas e a conexão ocupa só um cartão
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
