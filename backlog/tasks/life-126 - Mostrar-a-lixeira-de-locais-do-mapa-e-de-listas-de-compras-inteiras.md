---
id: LIFE-126
title: Mostrar a lixeira de locais do mapa e de listas de compras inteiras
status: Done
assignee:
  - '@claude'
created_date: '2027-01-02T05:14:58Z'
updated_date: '2027-01-02T05:35:49Z'
field_updated_at:
  status: '2027-01-02T05:35:49.193Z'
  assignee: '2027-01-02T05:32:13.728Z'
  content: '2027-01-02T05:35:49.193Z'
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
  - at: '2027-01-02T05:32:13Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:35:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Locais do mapa e listas de compras removidas inteiras só voltam pelo Desfazer, que dura 8 segundos. Depois disso continuam guardados, mas nenhuma tela os mostra. Ficou de fora da LIFE-106.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Um local apagado pode ser visto e restaurado pelo app
- [x] #2 Uma lista de compras removida pode ser vista e restaurada, com os itens que tinha
- [x] #3 Quem só pode ler o espaço vê, mas não restaura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Lixeira de locais em Locais e mapas e Listas removidas na Casa, com restaurar para quem edita. A lista volta com os itens e as marcas que tinha, respeitando o limite de 20 listas. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
