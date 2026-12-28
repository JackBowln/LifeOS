---
id: LIFE-104
title: Corrigir destaque torto na página girada do leitor de PDF
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T14:22:25Z'
updated_date: '2026-12-28T10:20:45Z'
field_updated_at:
  status: '2026-12-28T10:20:45.729Z'
  assignee: '2026-12-28T10:20:45.666Z'
  content: '2026-12-28T10:20:45.729Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 104000
workflow_history:
  - at: '2026-12-24T14:22:25Z'
    status: To Do
  - at: '2026-12-28T10:20:45Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T10:20:45Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ao buscar em um PDF com página girada, às vezes o destaque aparece deitado em vez de acompanhar a palavra. A posição é medida antes de o navegador aplicar a rotação (render em PdfViewer.vue espera dois quadros, o que nem sempre basta). Já existia antes da LIFE-96: na versão 6cdc46b, 2 falhas em 48 repetições do E2E de página girada no celular.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O destaque acompanha a palavra na página girada sempre que a página é aberta ou redesenhada
- [x] #2 O E2E de página girada passa em 100 repetições seguidas no celular
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Resolvida junto com a LIFE-111. Com movimento reduzido, o CSS global transformava o giro da página em animação, e o destaque era medido na posição antiga. A camada de texto não tem mais transição. O E2E de página girada passou 100 vezes seguidas no celular emulado.
<!-- SECTION:FINAL_SUMMARY:END -->
