---
id: LIFE-20
title: Exportar notas e tratar conteúdo colado
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:40Z'
updated_date: '2026-12-22T23:52:40Z'
field_updated_at:
  status: '2026-12-22T23:51:33.169Z'
  assignee: '2026-12-22T23:39:34.949Z'
  content: '2026-12-22T23:52:40.501Z'
labels:
  - notas
milestone: m-2
dependencies:
  - LIFE-10
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 23000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-22T23:39:34Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T23:51:33Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Notas são exportadas em Markdown, HTML e PDF sem scripts
- [x] #2 Conteúdo e URLs colados são sanitizados
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Exportação da nota em Markdown, HTML (arquivo único) e PDF pela impressão do navegador, sem scripts; colagem só aceita links http, https e mailto e imagens http, https e anexo (ADR-107). O menu / passou a respeitar a barra do editor. Dois testes instáveis corrigidos (LIFE-85 e editor). Verificado: lint, tipos, unitários, build, regras 155, E2E 314 (2 pulados) em desktop e celular, com imagem real dentro do HTML; PDF real gerado no Chromium a partir da página exportada. Não verificado: janela de impressão de verdade, Firefox, Safari, produção. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
