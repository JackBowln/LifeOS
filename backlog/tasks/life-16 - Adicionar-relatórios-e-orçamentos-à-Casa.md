---
id: LIFE-16
title: Adicionar relatórios e orçamentos à Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T23:01:26Z'
field_updated_at:
  status: '2026-12-22T23:01:26.342Z'
  assignee: '2026-12-22T22:53:45.249Z'
  content: '2026-12-22T23:01:26.343Z'
labels:
  - pedido
  - casa
milestone: m-2
dependencies:
  - LIFE-12
references:
  - docs/CASA_PARIDADE.md
priority: low
type: feature
ordinal: 18000
workflow_history:
  - at: '2026-12-22T16:27:40Z'
    status: To Do
  - at: '2026-12-22T22:53:45Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T23:01:26Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Equivale ao relatório de despesas da origem, com orçamentos da fase 6.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O relatório mostra gastos por pessoa, casal e período
- [x] #2 Há orçamento por categoria com alerta
- [x] #3 Os gráficos são acessíveis
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Aba Relatórios na Casa: total, categorias, meses, pessoas e casais por mês, ano ou tudo e por moeda. Categoria opcional na compra. Orçamento mensal por categoria com aviso a partir de 80%, no topo da Casa. Barras repetem o valor escrito; pessoas e casais em tabela. ADR-103. Não publicado: exige regras, funções e site.
<!-- SECTION:FINAL_SUMMARY:END -->
