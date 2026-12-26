---
id: LIFE-108
title: Abrir links das notas com um toque e copiar a nota inteira
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T22:38:30Z'
updated_date: '2026-12-26T13:24:30Z'
field_updated_at:
  status: '2026-12-26T13:24:30.875Z'
  assignee: '2026-12-26T13:12:24.330Z'
  content: '2026-12-26T13:24:30.875Z'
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
  - at: '2026-12-26T13:12:24Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T13:24:30Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tocar ou clicar em um link no editor visual de notas passa a abri-lo em nova aba; hoje só posiciona o cursor. Um botão Copiar nota leva título e texto para outro app, com formatação.

Pedido do dono em 2026-12-25. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 No celular, um toque em um link http ou https no editor visual abre o endereço em nova aba, e a nota não muda
- [x] #2 No computador, um clique no link faz o mesmo, e links entre notas continuam abrindo a nota
- [x] #3 Link de e-mail abre o aplicativo de e-mail, e endereço não permitido não abre nada
- [x] #4 Segurar ou arrastar sobre o link seleciona o texto, sem abrir
- [x] #5 Tocar logo depois do link e usar o botão Link permite trocar ou remover o endereço
- [x] #6 Copiar nota leva título e texto da tela, com títulos, listas e links formatados; em app só de texto, chega sem símbolos de Markdown e com os endereços
- [x] #7 O botão fica desativado em nota vazia, e uma falha ao copiar mostra aviso de erro
- [x] #8 Imagem enviada aparece na cópia como texto com a descrição, e o aviso informa que ela não foi junto
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Um toque ou clique em um link do editor visual abre o endereço em nova aba, e o de e-mail abre o aplicativo sem o aviso de texto não salvo. Copiar nota leva título e texto, com formatação ou como texto limpo; imagens enviadas viram a descrição (ADR-137). Verificado: pnpm check; E2E completo em desktop e celular; E2E de Notas em Firefox e WebKit; capturas nos dois temas. O conteúdo copiado só foi lido no Chromium. Não verificado: celular físico, app instalado, abertura real do aplicativo de e-mail e colagem em WhatsApp, e-mail ou Word.
<!-- SECTION:FINAL_SUMMARY:END -->
