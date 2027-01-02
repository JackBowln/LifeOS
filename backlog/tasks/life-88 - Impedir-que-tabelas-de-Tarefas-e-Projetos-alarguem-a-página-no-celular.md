---
id: LIFE-88
title: Impedir que tabelas de Tarefas e Projetos alarguem a página no celular
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T13:03:03Z'
updated_date: '2027-01-02T04:53:16Z'
field_updated_at:
  status: '2027-01-02T04:53:16.230Z'
  assignee: '2027-01-02T04:51:30.743Z'
  content: '2027-01-02T04:53:16.230Z'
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
  - at: '2027-01-02T04:51:30Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T04:53:16Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Na LIFE-28, a tabela de itens de Coleções deixava a página 12 px mais larga que o celular, por causa de textos invisíveis (sr-only) dentro da área com rolagem horizontal. Tarefas e Projetos usam o mesmo padrão de marcação. Falta medir se o defeito aparece neles.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Em 393 px, a largura da página não passa da tela em Tarefas e Projetos, em todas as visões
- [x] #2 Um teste E2E no celular cobre a largura
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Medido em 393 px: nenhuma visão de Tarefas e Projetos passa da tela. O defeito existia nas duas tabelas (492 e 287 px sem a correção) e já tinha sido corrigido na LIFE-96. Faltava o teste: largura.spec.ts percorre todas as visões em desktop e celular. Nenhum código do app mudou.
<!-- SECTION:FINAL_SUMMARY:END -->
