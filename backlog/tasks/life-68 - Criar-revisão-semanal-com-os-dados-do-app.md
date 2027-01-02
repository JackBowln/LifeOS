---
id: LIFE-68
title: Criar revisão semanal com os dados do app
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:47:25Z'
updated_date: '2027-01-02T03:28:03Z'
field_updated_at:
  status: '2027-01-02T03:28:03.428Z'
  assignee: '2027-01-02T03:15:54.913Z'
  content: '2027-01-02T03:28:03.428Z'
labels:
  - pedido
  - evolucao
milestone: m-2
dependencies: []
references:
  - LifeOS_Prompt_Mestre.md
  - apps/web/src/core/automations/alert-rules.ts
priority: low
type: feature
ordinal: 68000
workflow_history:
  - at: '2026-12-22T16:47:25Z'
    status: To Do
  - at: '2027-01-02T03:15:54Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T03:28:03Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Hoje os dados da semana ficam espalhados pelos módulos. O resumo segue regras fixas, sem IA.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O resumo da semana reúne tarefas, hábitos, foco e finanças a partir dos dados gravados
- [x] #2 Seção sem dados aparece como vazia, sem número inventado
- [x] #3 A semana respeita o fuso e o primeiro dia escolhidos nas preferências
- [x] #4 Dados privados não aparecem para outras pessoas do espaço
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Tela /revisao com tarefas, hábitos, foco e finanças da semana, no fuso e no primeiro dia das preferências. Calculada na hora: nada novo no banco. Hábitos, foco e finanças saem de users/{uid}, que só a própria pessoa lê. E2E completo: 592 passaram. Tarefa repetida não conta como concluída, porque não guarda a data.
<!-- SECTION:FINAL_SUMMARY:END -->
