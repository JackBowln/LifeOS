---
id: LIFE-48
title: Criar servidor MCP do LifeOS
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-29T10:53:42Z'
field_updated_at:
  status: '2026-12-29T10:53:42.564Z'
  assignee: '2026-12-29T10:36:22.304Z'
  content: '2026-12-29T10:53:42.564Z'
labels:
  - ia
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/.env.example
  - apps/web/e2e/shell.spec.ts
  - apps/web/package.json
  - apps/web/src/core/config/env.ts
  - apps/web/src/core/firebase/firebase.ts
  - apps/web/src/core/spaces/spaces.api.ts
  - apps/web/src/modules/settings/SettingsPage.vue
  - docs/ARCHITECTURE.md
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - docs/INTEGRATIONS.md
  - functions/package.json
  - functions/src/domain/errors.ts
  - functions/src/endpoints/callables.ts
  - functions/src/index.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src/spaces.ts
  - pnpm-lock.yaml
  - tests/rules/vitest.config.ts
  - apps/web/e2e/mcp.spec.ts
  - apps/web/src/modules/settings/McpSection.vue
  - functions/src/application/mcp.service.ts
  - functions/src/endpoints/mcp-server.test.ts
  - functions/src/endpoints/mcp-server.ts
  - functions/src/endpoints/mcp.ts
  - functions/src/infrastructure/mcp-store.ts
  - packages/contracts/src/mcp.ts
priority: low
type: feature
ordinal: 52000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-29T10:36:22Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T10:53:42Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O acesso é autenticado, com escopos e auditoria
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Contratos do acesso: permissões, espaços, validade.
2. Funções mcp, createMcpAccess, listMcpAccess e revokeMcpAccess, com papel conferido a cada chamada e auditoria.
3. Configurações: grupo Assistentes de IA, para criar, copiar e revogar acessos.
4. Testes com o cliente MCP oficial: no pnpm check (emulador do Firestore) e no E2E (desktop e celular).
5. ADR-149, INTEGRATIONS, IMPLEMENTATION_STATUS, ARCHITECTURE e planilha.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Servidor MCP remoto (função mcp) com acessos criados e revogados em Configurações, em Assistentes de IA: token de 90 dias guardado só como hash, permissões e espaços por acesso, papel conferido a cada chamada e auditoria sem conteúdo. Ferramentas: listar_espacos, buscar, ler e capturar; nada é alterado nem apagado. Ver ADR-149.

Verificado em 2026-12-29: todas as etapas do pnpm check (206 testes de regras, 7 deles com o cliente MCP oficial no emulador: sem token, vencido ou revogado e outro espaço) e a suíte E2E completa (512 passaram, 4 pulados), com a tela em desktop e celular.

Não verificado: produção, Claude Code, claude.ai e conta real. Nada foi publicado; passos em docs/INTEGRATIONS.md. Limites: sem OAuth e sem limite de chamadas por acesso.
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-29T10:36:22Z by @claude

> Onde o servidor roda e como o assistente entra na conta?

Answered 2026-12-29T10:36:22Z by @dono

> Remoto, em uma função do Firebase, com token criado e revogado em Configurações, válido por 90 dias. Sem OAuth por enquanto.

### Q2

Asked 2026-12-29T10:36:22Z by @claude

> Quais dados ficam expostos?

Answered 2026-12-29T10:36:22Z by @dono

> Tarefas, projetos, caixa de entrada e notas, só dos espaços escolhidos em cada acesso. O diário fica de fora.

### Q3

Asked 2026-12-29T10:36:22Z by @claude

> Só leitura ou também escrita?

Answered 2026-12-29T10:36:22Z by @dono

> Ler e capturar na caixa de entrada, com permissão separada. Nada é alterado nem apagado.

### Q4

Asked 2026-12-29T10:36:22Z by @claude

> Como dividir a pasta com a LIFE-47?

Answered 2026-12-29T10:36:22Z by @dono

> Esperar a LIFE-47 terminar.
<!-- SECTION:QUESTIONS:END -->
