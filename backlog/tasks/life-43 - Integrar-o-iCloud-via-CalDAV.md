---
id: LIFE-43
title: Integrar o iCloud via CalDAV
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-28T14:31:56Z'
field_updated_at:
  status: '2026-12-28T14:31:56.175Z'
  assignee: '2026-12-28T14:16:10.150Z'
  content: '2026-12-28T14:31:56.175Z'
labels:
  - conexoes
  - agenda
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 46000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-28T14:16:10Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T14:31:56Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Importar e exportar ICS já funciona.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Eventos do iCloud são lidos com a credencial cifrada no servidor
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A pessoa conecta o iCloud com uma senha de app, e o Calendário mostra os eventos dos seus calendários, separados dos do Google. A senha é cifrada com AES-256-GCM, chave no Secret Manager, presa ao usuário e à conexão, e só vai a endereços do iCloud. Repetições são desdobradas no servidor com ical.js. Desconectar apaga senha e eventos. Desligado em produção até existir o segredo ICLOUD_CREDENTIAL_KEY e o build com VITE_ICLOUD_CALENDAR=true (passos em docs/INTEGRATIONS.md, ADR-143). Verificado com respostas de exemplo e Firestore emulado; nunca com uma conta real do iCloud nem em celular físico.
<!-- SECTION:FINAL_SUMMARY:END -->
