---
id: LIFE-108
title: Abrir links das notas com um toque e copiar a nota inteira
status: To Do
assignee: []
created_date: '2026-12-25T22:38:30Z'
labels:
  - pedido
  - notas
milestone: m-0
dependencies: []
priority: high
type: enhancement
ordinal: 108000
workflow_history:
  - at: '2026-12-25T22:38:30Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tocar ou clicar em um link no editor visual de notas passa a abri-lo em nova aba; hoje só posiciona o cursor. Um botão Copiar nota leva título e texto para outro app, com formatação.

Pedido do dono em 2026-12-25. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 No celular, um toque em um link http ou https no editor visual abre o endereço em nova aba, e a nota não muda
- [ ] #2 No computador, um clique no link faz o mesmo, e links entre notas continuam abrindo a nota
- [ ] #3 Link de e-mail abre o aplicativo de e-mail, e endereço não permitido não abre nada
- [ ] #4 Segurar ou arrastar sobre o link seleciona o texto, sem abrir
- [ ] #5 Tocar logo depois do link e usar o botão Link permite trocar ou remover o endereço
- [ ] #6 Copiar nota leva título e texto da tela, com títulos, listas e links formatados; em app só de texto, chega sem símbolos de Markdown e com os endereços
- [ ] #7 O botão fica desativado em nota vazia, e uma falha ao copiar mostra aviso de erro
- [ ] #8 Imagem enviada aparece na cópia como texto com a descrição, e o aviso informa que ela não foi junto
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
