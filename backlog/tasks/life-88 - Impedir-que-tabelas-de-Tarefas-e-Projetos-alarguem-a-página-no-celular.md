---
id: LIFE-88
title: Impedir que tabelas de Tarefas e Projetos alarguem a página no celular
status: To Do
assignee: []
created_date: '2026-12-23T13:03:03Z'
labels:
  - tarefas
  - projetos
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 88000
workflow_history:
  - at: '2026-12-23T13:03:03Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Na LIFE-28, a tabela de itens de Coleções deixava a página 12 px mais larga que o celular, por causa de textos invisíveis (sr-only) dentro da área com rolagem horizontal. Tarefas e Projetos usam o mesmo padrão de marcação. Falta medir se o defeito aparece neles.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Em 393 px, a largura da página não passa da tela em Tarefas e Projetos, em todas as visões
- [ ] #2 Um teste E2E no celular cobre a largura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
