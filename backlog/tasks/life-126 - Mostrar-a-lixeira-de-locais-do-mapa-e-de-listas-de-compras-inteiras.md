---
id: LIFE-126
title: Mostrar a lixeira de locais do mapa e de listas de compras inteiras
status: To Do
assignee: []
created_date: '2027-01-02T05:14:58Z'
labels:
  - tarefas
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 126000
workflow_history:
  - at: '2027-01-02T05:14:58Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Locais do mapa e listas de compras removidas inteiras só voltam pelo Desfazer, que dura 8 segundos. Depois disso continuam guardados, mas nenhuma tela os mostra. Ficou de fora da LIFE-106.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Um local apagado pode ser visto e restaurado pelo app
- [ ] #2 Uma lista de compras removida pode ser vista e restaurada, com os itens que tinha
- [ ] #3 Quem só pode ler o espaço vê, mas não restaura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
