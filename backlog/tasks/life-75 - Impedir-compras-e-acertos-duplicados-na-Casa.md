---
id: LIFE-75
title: Impedir compras e acertos duplicados na Casa
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T17:10:28Z'
updated_date: '2026-12-22T17:14:17Z'
field_updated_at:
  status: '2026-12-22T17:14:17.704Z'
  content: '2026-12-22T17:14:17.704Z'
labels:
  - pedido
  - casa
milestone: m-0
dependencies: []
references:
  - apps/web/src/modules/casa/CasaPage.vue
  - functions/src/application/casa.service.ts
modified_files:
  - apps/web/src/modules/casa/CasaPage.vue
  - apps/web/src/core/casa/casa.retry.ts
  - apps/web/src/core/casa/casa.retry.test.ts
  - apps/web/e2e/casa.spec.ts
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: bug
ordinal: 75000
workflow_history:
  - at: '2026-12-22T17:10:28Z'
    status: In Progress
  - at: '2026-12-22T17:14:17Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido em 2026-12-22, ao revisar a LIFE-11. A tela cria um identificador novo a cada clique e não bloqueia o botão durante a gravação. Clique duplo ou nova tentativa após queda de rede pode gravar duas vezes e errar os saldos.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Clique duplo em registrar compra ou acerto grava uma única vez
- [x] #2 Tentar de novo após resposta perdida não cria segundo registro
- [x] #3 Duas compras ou acertos iguais e intencionais continuam possíveis
- [x] #4 E2E em desktop e celular reproduz o clique duplo e a resposta perdida
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Um identificador por compra ou acerto, não por clique, e botão bloqueado durante a gravação; o servidor já ignorava ids repetidos. Se a compra mudou após uma tentativa que tinha sido gravada, a tela avisa e mantém o formulário. Os testes novos falharam antes da correção e passaram depois. Verificado: as etapas do pnpm check (regras 126, contratos 144, web 356, funções 107) e E2E completo em desktop e celular (215 passaram, 1 pulado). Limite: recarregar ou sair da Casa entre as tentativas perde o identificador.
<!-- SECTION:FINAL_SUMMARY:END -->
