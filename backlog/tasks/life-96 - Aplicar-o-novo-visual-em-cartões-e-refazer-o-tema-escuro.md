---
id: LIFE-96
title: Aplicar o novo visual em cartões e refazer o tema escuro
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T12:56:09Z'
updated_date: '2026-12-24T14:22:25Z'
field_updated_at:
  status: '2026-12-24T14:22:25.474Z'
  assignee: '2026-12-24T14:06:42.286Z'
  content: '2026-12-24T14:22:25.474Z'
labels:
  - pedido
  - design
milestone: m-0
dependencies: []
priority: high
type: enhancement
ordinal: 96000
workflow_history:
  - at: '2026-12-24T12:56:09Z'
    status: To Do
  - at: '2026-12-24T14:06:42Z'
    from: To Do
    status: In Progress
  - at: '2026-12-24T14:22:25Z'
    checked: {ac: [1, 2, 3, 4, 5, 6], dod: [1, 2, 3]}
  - at: '2026-12-24T14:22:25Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Troca a folha pautada por um visual em cartões, no estilo dos Ajustes e da Saúde da Apple, em todas as telas. Refaz o tema escuro para que fundo, cartão e campo se distingam. É a base das demais tarefas do redesenho.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Todas as telas do menu usam fundo, cartões arredondados e espaçamento definidos em um novo ADR, sem a linha grossa no topo das seções
- [x] #2 No tema escuro, o cartão se distingue do fundo com contraste de pelo menos 1,2:1, conferido por teste
- [x] #3 Textos, campos e foco passam no contraste WCAG AA nos dois temas
- [x] #4 Nenhuma tela tem cartão dentro de cartão nem rolagem lateral em 360, 768 e 1280 px
- [x] #5 Com movimento reduzido ligado no aparelho, as animações não aparecem
- [x] #6 As capturas de todas as telas nos dois temas, em celular e computador, foram revisadas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Folha pautada trocada por cartões em todas as telas, tema escuro em camadas, fonte do aparelho e ícones de módulo coloridos (ADR-130). O teste de design cobre todas as telas do menu e mede a posição real dos elementos, o que revelou e corrigiu botões e tabela fora da tela no celular. Verificado: lint, formatação, tipos, testes unitários, 180 testes de regras, build, 216 capturas revisadas. Suíte E2E: 385 passaram, 2 pulados e 1 falha intermitente antiga no PDF girado (LIFE-104). WebKit em design, estrutura e tarefas. Não testado em celular real nem no Firefox.
<!-- SECTION:FINAL_SUMMARY:END -->
