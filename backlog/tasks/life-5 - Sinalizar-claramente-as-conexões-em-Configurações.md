---
id: LIFE-5
title: Sinalizar claramente as conexões em Configurações
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T18:03:25Z'
field_updated_at:
  status: '2026-12-22T18:03:25.810Z'
  assignee: '2026-12-22T17:53:17.497Z'
  content: '2026-12-22T18:03:25.810Z'
labels:
  - pedido
  - conexoes
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/settings/IntegrationsSection.vue
  - apps/web/src/core/integrations/status.ts
modified_files:
  - apps/web/src/modules/settings
  - apps/web/src/core/integrations
  - functions/src/integrations
  - functions/src/infrastructure/integration-store.ts
  - packages/contracts/src/integrations.ts
  - apps/web/e2e/integracoes.spec.ts
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: feature
ordinal: 5000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
  - at: '2026-12-22T17:53:17Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T18:03:25Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Spotify e ListenBrainz já conectam e desconectam. A tela, porém, ainda afirma que nada está conectado e mistura provedor disponível com conta conectada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Provedor disponível e conta conectada aparecem separados
- [x] #2 O texto "Nada aqui está conectado" deixa de contradizer as contas conectadas
- [x] #3 Cada conta mostra a última atualização bem-sucedida e o erro com ação, também após recarregar
- [x] #4 Spotify e ListenBrainz usam o mesmo padrão visual
- [x] #5 Testes cobrem troca de conta, consentimento negado, expiração e revogação
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Configurações separa Contas conectadas de Serviços disponíveis. Spotify, ListenBrainz e Discogs usam o mesmo cartão, com conta, última atualização e erro com ação, gravados pelo backend (ADR-088). A lista de escutas saiu de Configurações e fica em Música. Exige publicar as funções, NÃO publicadas. Verificado: etapas do pnpm check (funções 113, contratos 144, web 371, regras 126) e E2E completo em desktop e celular (241 passaram, 1 pulado). Um teste novo falhou 1 vez em repetição sob carga, sem causa confirmada; a espera foi ampliada. Não testado contra Spotify e ListenBrainz reais.
<!-- SECTION:FINAL_SUMMARY:END -->
