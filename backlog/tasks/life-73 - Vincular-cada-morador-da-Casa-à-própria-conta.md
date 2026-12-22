---
id: LIFE-73
title: Vincular cada morador da Casa à própria conta
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:47:26Z'
updated_date: '2026-12-22T18:23:49Z'
field_updated_at:
  status: '2026-12-22T18:23:49.183Z'
  assignee: '2026-12-22T18:18:32.883Z'
  content: '2026-12-22T18:23:49.183Z'
labels:
  - pedido
  - casa
milestone: m-0
dependencies: []
references:
  - docs/CASA_PARIDADE.md
  - packages/contracts/src/casa.ts
modified_files:
  - apps/web/e2e/casa.spec.ts
  - apps/web/e2e/fixtures.ts
  - apps/web/src/core/casa/casa.repo.ts
  - apps/web/src/core/casa/casa.store.ts
  - apps/web/src/core/spaces/spaces.api.ts
  - apps/web/src/modules/casa/CasaPage.vue
  - apps/web/src/modules/spaces/AcceptInvitePage.vue
  - apps/web/src/modules/spaces/SpacesPage.vue
  - docs/CASA_PARIDADE.md
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - firestore.rules
  - functions/src/application/ports.ts
  - functions/src/application/spaces.service.test.ts
  - functions/src/application/spaces.service.ts
  - functions/src/domain/errors.ts
  - functions/src/endpoints/callables.ts
  - functions/src/index.ts
  - functions/src/infrastructure/firestore-store.ts
  - functions/src/infrastructure/memory-store.ts
  - packages/contracts/src/casa.ts
  - packages/contracts/src/spaces.ts
  - tests/rules/casa.test.ts
priority: high
type: feature
ordinal: 73000
workflow_history:
  - at: '2026-12-22T16:47:26Z'
    status: To Do
  - at: '2026-12-22T18:18:32Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T18:23:49Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sugestão aprovada pelo dono em 2026-12-22. As pessoas da Casa são cadastros sem ligação com a conta de quem entra. A matriz de paridade prevê o vínculo por convite.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cada pessoa só pode vincular a própria conta, por convite
- [x] #2 Uma pessoa sem conta continua funcionando nas compras e acertos
- [x] #3 Desfazer o vínculo preserva compras, saldos e acertos
- [x] #4 Testes de regras impedem vincular a conta de outra pessoa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Vínculo pessoa-conta em casaPersonLinks, escrito só pelo servidor (ADR-089). Nasce do convite do espaço com uma pessoa da Casa; o dono vincula a própria conta em Sou eu. A própria pessoa ou o dono desfaz, e sair do espaço também. Compras, acertos e saldos não mudam. Verificado: lint, formatação, tipos, build, unitários (funções 120, contratos 144, web 371), regras 129, E2E em desktop e celular. Não publicado: exige regras, funções e site, nessa ordem.
<!-- SECTION:FINAL_SUMMARY:END -->
