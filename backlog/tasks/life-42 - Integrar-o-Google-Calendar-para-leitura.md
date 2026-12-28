---
id: LIFE-42
title: Integrar o Google Calendar para leitura
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-28T10:36:09Z'
field_updated_at:
  status: '2026-12-28T10:36:09.162Z'
  assignee: '2026-12-28T10:20:45.888Z'
  content: '2026-12-28T10:36:09.162Z'
labels:
  - conexoes
  - agenda
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 45000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-28T10:20:45Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T10:36:09Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Depende de cliente OAuth criado pelo dono.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Eventos são lidos com escopo mínimo e sincronização incremental
- [x] #2 É possível desconectar e apagar os dados
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A pessoa conecta a conta em Configurações, e o Calendário mostra os eventos da agenda principal, só para ela. Escopo calendar.events.owned.readonly, leitura incremental com syncToken e leitura completa mensal ou em 410. Desconectar revoga no Google e apaga conexão, tokens e eventos. Desligado em produção até existirem os segredos GOOGLE_CALENDAR_* e o build com VITE_GOOGLE_CALENDAR=true (passos em docs/INTEGRATIONS.md, ADR-142). Verificado com respostas de exemplo e com o Firestore emulado; nunca com uma conta real do Google nem em celular físico.
<!-- SECTION:FINAL_SUMMARY:END -->
