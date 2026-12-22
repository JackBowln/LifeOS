---
id: LIFE-68
title: Criar revisão semanal com os dados do app
status: To Do
assignee: []
created_date: '2026-12-22T16:47:25Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. Hoje os dados da semana ficam espalhados pelos módulos. O resumo segue regras fixas, sem IA.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O resumo da semana reúne tarefas, hábitos, foco e finanças a partir dos dados gravados
- [ ] #2 Seção sem dados aparece como vazia, sem número inventado
- [ ] #3 A semana respeita o fuso e o primeiro dia escolhidos nas preferências
- [ ] #4 Dados privados não aparecem para outras pessoas do espaço
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
