---
id: LIFE-116
title: Permitir publicar funções quando falta a chave de outra integração
status: Done
assignee:
  - '@claude'
created_date: '2026-12-29T15:58:41Z'
updated_date: '2026-12-29T16:02:30Z'
field_updated_at:
  status: '2026-12-29T16:02:30.006Z'
  content: '2026-12-29T16:02:30.006Z'
labels:
  - conexoes
milestone: m-1
dependencies: []
references:
  - functions/src/infrastructure/integrations.ts
modified_files:
  - functions/src/infrastructure/integrations.ts
  - functions/src/infrastructure/integrations.test.ts
  - docs/INTEGRATIONS.md
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: bug
ordinal: 116000
workflow_history:
  - at: '2026-12-29T15:58:41Z'
    status: In Progress
  - at: '2026-12-29T16:02:30Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Em 2026-12-29, a publicação das funções da LIFE-48 foi recusada por falta de GMAIL_CLIENT_ID, que elas não usam. O defineSecret registra a chave para o projeto inteiro, e o Firebase cobra todas as registradas, mesmo ao publicar funções pelo nome. A documentação dizia que publicar pelo nome evitava isso.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Publicar pelo nome uma função que não usa a chave ausente passa na conferência do Firebase
- [x] #2 Publicar uma função que usa a chave ausente continua recusado, com o nome da chave
- [x] #3 Cada função continua recebendo só as chaves que lista
- [x] #4 docs/INTEGRATIONS.md descreve o comportamento correto
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
As chaves deixaram de usar defineSecret, que as registrava no projeto inteiro. Agora o Firebase confere só as chaves das funções publicadas (ADR-151).

Verificado em 2026-12-29 com simulações (--dry-run) no projeto real: as funções do MCP, do assistente e do GitHub passam; a do Gmail continua recusada, com o nome das três chaves que faltam. As 60 funções recebem as mesmas chaves de antes. Todas as etapas do pnpm check passaram, cada uma à parte. O item de E2E foi removido porque não há tela.

Não verificado: publicação de verdade e E2E, que o CI roda depois do push.
<!-- SECTION:FINAL_SUMMARY:END -->
