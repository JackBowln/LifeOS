---
id: LIFE-106
title: >-
  Mostrar a lixeira de projetos, caixa de entrada, etapas e itens que hoje não
  têm
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T15:20:11Z'
updated_date: '2027-01-02T05:14:49Z'
field_updated_at:
  status: '2027-01-02T05:14:49.142Z'
  assignee: '2027-01-02T05:08:44.453Z'
  content: '2027-01-02T05:14:49.142Z'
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
  - at: '2027-01-02T05:08:44Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T05:14:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Projetos, modelos de projeto, itens da caixa de entrada, etapas de curso, itens de roteiro e itens da lista de compras vão para a lixeira, mas nenhuma tela mostra essa lixeira. Depois dos 8 segundos do Desfazer (LIFE-97), não há como trazê-los de volta pelo app, embora continuem guardados.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cada um desses tipos pode ser visto na lixeira e restaurado pelo app
- [x] #2 Quem só pode ler o espaço vê a lixeira, mas não restaura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Projetos, modelos, caixa de entrada, etapas de curso, roteiro e itens de compra mostram os apagados no fim da lista, com Restaurar para quem edita. O leitor só vê (ADR-177). Em compras aparece Retirados e comprados, porque o registro não separa os dois. Não publicado: só o site.
<!-- SECTION:FINAL_SUMMARY:END -->
