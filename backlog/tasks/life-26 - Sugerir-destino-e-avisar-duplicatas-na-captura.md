---
id: LIFE-26
title: Sugerir destino e avisar duplicatas na captura
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T11:34:50Z'
field_updated_at:
  status: '2026-12-23T11:34:50.604Z'
  assignee: '2026-12-23T11:24:35.921Z'
  content: '2026-12-23T11:34:50.604Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 29000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T11:24:35Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T11:34:50Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A captura sugere um destino editável
- [x] #2 Possível duplicata por imagem ou código gera aviso, sem mesclar automaticamente
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O cadastro por foto sugere a coleção de destino com o motivo e avisa quando o código de barras ou a foto já está em outro item, sem mesclar (ADR-112). Verificado: pnpm check, regras, 332 E2E em desktop e celular e 166 no WebKit local. Não verificado: leitura de código numa foto real (simulada no teste), fotos reais, Firefox e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
