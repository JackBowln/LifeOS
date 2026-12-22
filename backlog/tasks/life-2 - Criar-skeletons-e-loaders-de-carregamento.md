---
id: LIFE-2
title: Criar skeletons e loaders de carregamento
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.043Z'
labels:
  - pedido
  - design
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: high
type: feature
ordinal: 2000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoje os carregamentos mostram só o texto "Carregando…".
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Componente de skeleton usa os tokens e respeita movimento reduzido
- [ ] #2 Hoje, Tarefas, Notas, Coleções e Música usam o skeleton
- [ ] #3 Botões de salvar, enviar e conectar mostram estado ocupado e ficam desabilitados
- [ ] #4 Teste confirma que o skeleton some ao carregar e tem rótulo acessível
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
