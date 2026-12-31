---
id: LIFE-123
title: Enviar a lista de compras direto pelo WhatsApp, formatada
status: Done
assignee: []
created_date: '2026-12-31T15:08:01Z'
updated_date: '2026-12-31T15:11:40Z'
field_updated_at:
  status: '2026-12-31T15:11:40.544Z'
  content: '2026-12-31T15:11:40.544Z'
labels:
  - pedido
  - casa
milestone: m-1
dependencies:
  - LIFE-120
priority: medium
type: enhancement
ordinal: 123000
workflow_history:
  - at: '2026-12-31T15:08:01Z'
    status: In Progress
  - at: '2026-12-31T15:11:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Para mandar a lista pelo WhatsApp é preciso abrir o menu de compartilhar do aparelho e procurar o app, e o texto chega sem destaque. Compartilhar ganha a opção WhatsApp, que abre a conversa a escolher com a lista já formatada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Compartilhar tem a opção WhatsApp, que abre o WhatsApp com a lista pronta para escolher a conversa
- [x] #2 Nome da lista e grupos saem em negrito, itens em tópicos com a quantidade, e os comprados riscados
- [x] #3 Nada é enviado sem a pessoa confirmar no WhatsApp
- [x] #4 Leitor também envia, mas continua sem a opção de link; com a lista vazia a opção não aparece
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Compartilhar ganhou a opção WhatsApp, que abre wa.me com a lista formatada para a pessoa escolher a conversa. Verificado com lint, formatação, tipos, testes unitários, regras, build e os E2E da Casa, de design e de privacidade em desktop e celular emulado, com o endereço interceptado. Não publicado. Não testado no WhatsApp real nem com lista muito longa.
<!-- SECTION:FINAL_SUMMARY:END -->
