---
id: LIFE-117
title: Deixar claro que Abrir no LifeOS ainda pede para capturar
status: Done
assignee:
  - '@claude'
created_date: '2026-12-29T16:22:00Z'
updated_date: '2026-12-29T16:32:28Z'
field_updated_at:
  status: '2026-12-29T16:32:28.819Z'
  assignee: '2026-12-29T16:22:19.076Z'
  content: '2026-12-29T16:32:28.819Z'
labels:
  - conexoes
milestone: m-1
dependencies: []
priority: medium
type: enhancement
ordinal: 117000
workflow_history:
  - at: '2026-12-29T16:22:00Z'
    status: To Do
  - at: '2026-12-29T16:22:19Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:32:28Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O dono entendeu que a extensão não funcionava: Abrir no LifeOS só preenche a Caixa de entrada, e o aviso de que falta tocar em Capturar passa despercebido. A confirmação continua, porque qualquer site pode montar o endereço que preenche a tela.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O botão da extensão diz que falta conferir e salvar no LifeOS
- [x] #2 Ao receber uma página, o botão Capturar já está selecionado e Enter grava
- [x] #3 Nada é gravado sem a ação da pessoa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O botão da extensão diz Conferir e salvar no LifeOS. A Caixa de entrada recebe a página com o botão Capturar já selecionado, e Enter grava. Nada é gravado sem essa ação. Verificado com pnpm check e E2E em desktop e celular, com a extensão no Chromium. Não publicado: exige publicar o site e recarregar a extensão. Não testado no Chrome do dono.
<!-- SECTION:FINAL_SUMMARY:END -->
