---
id: LIFE-5
title: Sinalizar claramente as conexões em Configurações
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.086Z'
labels:
  - pedido
  - conexoes
milestone: m-0
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - apps/web/src/modules/settings/IntegrationsSection.vue
  - apps/web/src/core/integrations/status.ts
priority: high
type: feature
ordinal: 5000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Spotify e ListenBrainz já conectam e desconectam. A tela, porém, ainda afirma que nada está conectado e mistura provedor disponível com conta conectada.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Provedor disponível e conta conectada aparecem separados
- [ ] #2 O texto "Nada aqui está conectado" deixa de contradizer as contas conectadas
- [ ] #3 Cada conta mostra a última atualização bem-sucedida e o erro com ação, também após recarregar
- [ ] #4 Spotify e ListenBrainz usam o mesmo padrão visual
- [ ] #5 Testes cobrem troca de conta, consentimento negado, expiração e revogação
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
