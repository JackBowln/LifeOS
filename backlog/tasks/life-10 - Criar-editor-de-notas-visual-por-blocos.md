---
id: LIFE-10
title: Criar editor de notas visual por blocos
status: To Do
assignee: []
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T16:33:13Z'
field_updated_at:
  content: '2026-12-22T16:33:13.266Z'
labels:
  - pedido
  - notas
milestone: m-1
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - docs/PROMPT_EVOLUCAO_LIFEOS.md
priority: medium
type: feature
ordinal: 10000
workflow_history:
  - at: '2026-12-22T16:27:39Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido de um editor parecido com Notion, Word ou Obsidian. A gravação continua em Markdown.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O editor cobre títulos, listas, checklists, tabelas, links, código, citações e imagens
- [ ] #2 O comando / insere blocos
- [ ] #3 Testes de ida e volta provam que o Markdown existente não se perde
- [ ] #4 O salvamento automático e a proteção entre abas continuam funcionando
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
