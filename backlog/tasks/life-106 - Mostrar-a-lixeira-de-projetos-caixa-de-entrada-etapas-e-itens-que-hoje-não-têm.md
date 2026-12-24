---
id: LIFE-106
title: >-
  Mostrar a lixeira de projetos, caixa de entrada, etapas e itens que hoje não
  têm
status: To Do
assignee: []
created_date: '2026-12-24T15:20:11Z'
labels:
  - tarefas
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 106000
workflow_history:
  - at: '2026-12-24T15:20:12Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Projetos, modelos de projeto, itens da caixa de entrada, etapas de curso, itens de roteiro e itens da lista de compras vão para a lixeira, mas nenhuma tela mostra essa lixeira. Depois dos 8 segundos do Desfazer (LIFE-97), não há como trazê-los de volta pelo app, embora continuem guardados.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Cada um desses tipos pode ser visto na lixeira e restaurado pelo app
- [ ] #2 Quem só pode ler o espaço vê a lixeira, mas não restaura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
