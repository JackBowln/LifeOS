---
id: LIFE-10
title: Criar editor de notas visual por blocos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:39Z'
updated_date: '2026-12-22T21:03:25Z'
field_updated_at:
  status: '2026-12-22T21:03:25.002Z'
  assignee: '2026-12-22T20:44:09.984Z'
  content: '2026-12-22T21:03:25.002Z'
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
  - at: '2026-12-22T20:44:09Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T21:03:25Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido de um editor parecido com Notion, Word ou Obsidian. A gravação continua em Markdown.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O editor cobre títulos, listas, checklists, tabelas, links, código, citações e imagens
- [x] #2 O comando / insere blocos
- [x] #3 Testes de ida e volta provam que o Markdown existente não se perde
- [x] #4 O salvamento automático e a proteção entre abas continuam funcionando
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Editor visual por blocos com Tiptap 3 sobre o mesmo Markdown (ADR-095), menu / e modo Markdown. Blocos não editados voltam caractere por caractere; o que o editor não representa vira bloco Markdown. Imagens no Storage, contadas pela limpeza de anexos. Verificado com unitários de ida e volta e E2E em desktop e celular emulado. Não verificado: celular físico, Firefox, Safari e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
