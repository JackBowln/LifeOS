---
id: LIFE-76
title: Tocar e mostrar cifras, partituras e letras das músicas
status: To Do
assignee: []
created_date: '2026-12-22T19:15:21Z'
updated_date: '2026-12-22T19:38:18Z'
field_updated_at:
  content: '2026-12-22T19:38:18.375Z'
labels:
  - musica
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 76000
workflow_history:
  - at: '2026-12-22T19:15:21Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono: ver cifras, partituras e letras das músicas do repertório e reproduzi-las pelo app. Fontes e direitos de uso ainda não foram escolhidos; a tarefa não deve publicar conteúdo protegido sem licença.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Cada música do repertório pode ter cifra, partitura ou letra anexada, com a origem registrada
- [ ] #2 A letra ou cifra aparece na tela da música, com alternativa quando não há conteúdo
- [ ] #3 A música pode ser reproduzida pela conexão já existente, sem gravar o áudio no app
- [ ] #4 A origem e a licença de cada conteúdo ficam visíveis ao lado dele
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
