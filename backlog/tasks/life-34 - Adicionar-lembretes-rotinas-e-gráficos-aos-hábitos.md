---
id: LIFE-34
title: Adicionar lembretes, rotinas e gráficos aos hábitos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-23T16:04:21Z'
field_updated_at:
  status: '2026-12-23T16:04:21.679Z'
  assignee: '2026-12-23T15:53:20.187Z'
  content: '2026-12-23T16:04:21.679Z'
labels:
  - evolucao
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 37000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T15:53:20Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T16:04:21Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Há rotinas matinal e noturna
- [x] #2 Há lembretes que podem ser desligados
- [x] #3 Calendário e gráficos mostram a evolução
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Rotina matinal e noturna, lembrete por horário dentro do app (barra em qualquer tela e central de avisos) que pode ser desligado por hábito ou de uma vez, calendário do mês e taxa das últimas 12 semanas por hábito. Dias antes da criação deixam de contar como não feitos nos quadradinhos. ADR-120. Regras do Firestore mudam: publicar antes do site. Verificado: verificação geral, 167 testes de regras, 360 E2E em desktop e celular e 180 no WebKit. Não verificado: Firefox, celular real e produção. Sem notificação fora do app (LIFE-65).
<!-- SECTION:FINAL_SUMMARY:END -->
