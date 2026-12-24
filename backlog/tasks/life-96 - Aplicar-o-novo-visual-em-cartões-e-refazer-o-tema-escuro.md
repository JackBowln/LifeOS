---
id: LIFE-96
title: Aplicar o novo visual em cartões e refazer o tema escuro
status: To Do
assignee: []
created_date: '2026-12-24T12:56:09Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Troca a folha pautada por um visual em cartões, no estilo dos Ajustes e da Saúde da Apple, em todas as telas. Refaz o tema escuro para que fundo, cartão e campo se distingam. É a base das demais tarefas do redesenho.

Pedido do dono em 2026-12-24. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Todas as telas do menu usam fundo, cartões arredondados e espaçamento definidos em um novo ADR, sem a linha grossa no topo das seções
- [ ] #2 No tema escuro, o cartão se distingue do fundo com contraste de pelo menos 1,2:1, conferido por teste
- [ ] #3 Textos, campos e foco passam no contraste WCAG AA nos dois temas
- [ ] #4 Nenhuma tela tem cartão dentro de cartão nem rolagem lateral em 360, 768 e 1280 px
- [ ] #5 Com movimento reduzido ligado no aparelho, as animações não aparecem
- [ ] #6 As capturas de todas as telas nos dois temas, em celular e computador, foram revisadas
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
