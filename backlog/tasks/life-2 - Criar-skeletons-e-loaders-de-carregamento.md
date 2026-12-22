---
id: LIFE-2
title: Criar skeletons e loaders de carregamento
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T17:27:35Z'
field_updated_at:
  status: '2026-12-22T17:27:35.444Z'
  assignee: '2026-12-22T17:23:47.367Z'
  content: '2026-12-22T17:27:35.444Z'
labels:
  - pedido
  - design
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/src/shared/ui/Skeleton.vue
  - apps/web/src/shared/ui/Button.vue
  - apps/web/src/shared/ui/loading.test.ts
  - apps/web/src/core/organization/organization.store.ts
  - apps/web/src/modules
  - apps/web/e2e/carregamento.spec.ts
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: feature
ordinal: 2000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T17:23:47Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T17:27:35Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoje os carregamentos mostram só o texto "Carregando…".
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Componente de skeleton usa os tokens e respeita movimento reduzido
- [x] #2 Hoje, Tarefas, Notas, Coleções e Música usam o skeleton
- [x] #3 Botões de salvar, enviar e conectar mostram estado ocupado e ficam desabilitados
- [x] #4 Teste confirma que o skeleton some ao carregar e tem rótulo acessível
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Skeleton com tokens e rótulo acessível em Hoje, Tarefas, Notas, Diário, Coleções, Documentos e Música. Notas, Diário, Coleções e Documentos diziam que estavam vazios antes de carregar; agora esperam a primeira resposta. Button ganhou busy, aplicado aos botões de salvar, enviar e conectar; o indicador aparece só no botão acionado. Verificado: etapas do pnpm check (regras 126, contratos 144, web 360, funções 107) e E2E completo em desktop e celular (229 passaram, 1 pulado); após o ajuste final de cor, repetidos lint, formato, build, testes web e o E2E de carregamento. Fora do escopo: Caixa de entrada, Projetos, Calendário, Automações e Casa ainda mostram texto.
<!-- SECTION:FINAL_SUMMARY:END -->
