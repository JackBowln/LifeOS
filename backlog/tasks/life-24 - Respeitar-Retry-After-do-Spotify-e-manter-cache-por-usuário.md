---
id: LIFE-24
title: Respeitar Retry-After do Spotify e manter cache por usuário
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T00:20:40Z'
field_updated_at:
  status: '2026-12-23T00:20:40.707Z'
  assignee: '2026-12-23T00:14:26.095Z'
  content: '2026-12-23T00:20:40.707Z'
labels:
  - musica
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - functions/src/integrations/spotify.ts
priority: low
type: feature
ordinal: 27000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T00:14:26Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T00:20:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A consulta já para quando a tela fica oculta. Não encontrei tratamento de Retry-After no backend.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Após um 429, nenhuma chamada é feita antes do prazo informado
- [x] #2 Trocar de conta não mostra dados da conta anterior
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
429 do Spotify pausa todas as chamadas a ele até o Retry-After, em todas as contas e instâncias (integrationPauses, só backend); 30 s se não vier prazo. Leituras servem por 15 s à mesma conta e conexão. Sair, trocar ou desconectar uma conta apaga os dados de música do navegador e descarta respostas atrasadas (ADR-110). Verificado: lint, tipos, unitários, build, regras 156, E2E 326 (2 pulados) em desktop e celular, gravação da pausa no emulador do Firestore. Não verificado: 429 real do Spotify, Firefox, Safari, produção. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
