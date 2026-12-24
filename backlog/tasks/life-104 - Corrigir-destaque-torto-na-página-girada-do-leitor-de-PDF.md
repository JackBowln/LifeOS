---
id: LIFE-104
title: Corrigir destaque torto na página girada do leitor de PDF
status: To Do
assignee: []
created_date: '2026-12-24T14:22:25Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ao buscar em um PDF com página girada, às vezes o destaque aparece deitado em vez de acompanhar a palavra. A posição é medida antes de o navegador aplicar a rotação (render em PdfViewer.vue espera dois quadros, o que nem sempre basta). Já existia antes da LIFE-96: na versão 6cdc46b, 2 falhas em 48 repetições do E2E de página girada no celular.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O destaque acompanha a palavra na página girada sempre que a página é aberta ou redesenhada
- [ ] #2 O E2E de página girada passa em 100 repetições seguidas no celular
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
