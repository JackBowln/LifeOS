---
id: LIFE-52
title: Impor a política de segurança CSP
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2027-01-01T15:24:13Z'
field_updated_at:
  status: '2027-01-01T15:24:13.272Z'
  assignee: '2027-01-01T14:55:48.750Z'
  content: '2027-01-01T15:24:13.202Z'
labels:
  - seguranca
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
  - firebase.json
priority: low
type: feature
ordinal: 56000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2027-01-01T14:55:48Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T15:24:13Z'
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
  - at: '2027-01-01T15:24:13Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Hoje está em modo de relatório (ADR-081).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 As violações são coletadas
- [x] #2 Login Google, PDF, câmera e Spotify foram testados sob a CSP
- [x] #3 A política passa a bloquear
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A CSP passa a bloquear, e as violações são coletadas pela função cspReport, só com regra, origem e área do app (ADR-159). Testado sob a política: login com Google (real até a página da conta; entrada completa no emulador), leitor de PDF e anexo em outra aba, câmera simulada e Spotify simulado. Verificado: suíte E2E em desktop e celular (565 de 566 na rodada final; o teste do Discogs que falhou por lentidão passou em 4 repetições por tela), 235 de regras, unitários e build. Publicado em 2027-01-01, na versão c83e813. Não testado: conta Google real até o fim e aparelho físico.
<!-- SECTION:FINAL_SUMMARY:END -->
