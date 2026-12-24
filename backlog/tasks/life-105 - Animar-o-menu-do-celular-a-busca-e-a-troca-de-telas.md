---
id: LIFE-105
title: Animar o menu do celular, a busca e a troca de telas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T15:05:26Z'
updated_date: '2026-12-24T15:18:28Z'
field_updated_at:
  content: '2026-12-24T15:18:28.263Z'
  status: '2026-12-24T15:18:28.378Z'
labels:
  - pedido
  - design
milestone: m-0
dependencies:
  - LIFE-96
priority: medium
type: enhancement
ordinal: 105000
workflow_history:
  - at: '2026-12-24T15:05:26Z'
    status: In Progress
  - at: '2026-12-24T15:18:28Z'
    checked: {ac: [1, 2, 3, 4, 5], dod: [1, 2, 3]}
  - at: '2026-12-24T15:18:28Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O menu Mais, a busca e as telas aparecem e somem de uma vez. Animações curtas mostram de onde cada coisa vem e confirmam o toque, sem atrasar o uso.

Pedido do dono em 2026-12-24. A folha de criar e editar, com arrastar para fechar, fica na LIFE-97.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 No celular, o menu Mais sobe de baixo ao abrir e desce ao fechar, por toque fora, Esc ou escolha de um módulo
- [x] #2 A busca aparece e some com animação curta, sem atrasar a digitação
- [x] #3 Trocar de tela anima a entrada do conteúdo sem recarregar a página nem perder o que foi digitado em mudança só de filtro
- [x] #4 A barra inferior destaca a tela atual com movimento, e botões respondem ao toque
- [x] #5 Com reduzir movimento ligado no aparelho, nada disso se move e tudo continua funcionando
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Animações na casca do app (ADR-131): menu Mais, busca, troca de tela, barra inferior e botões. Teste novo em e2e/animacoes.spec.ts, em desktop e celular, com e sem reduzir movimento. Na suíte completa, 2 falhas de envio de arquivo coincidiram com erro ENOENT do emulador do Storage. Não conferido em celular real.
<!-- SECTION:FINAL_SUMMARY:END -->
