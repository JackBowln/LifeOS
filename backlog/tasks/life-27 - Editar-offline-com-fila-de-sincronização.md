---
id: LIFE-27
title: Editar offline com fila de sincronização
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:41Z'
updated_date: '2026-12-23T12:19:38Z'
field_updated_at:
  status: '2026-12-23T12:19:38.479Z'
  assignee: '2026-12-23T11:36:37.588Z'
  content: '2026-12-23T12:19:38.479Z'
labels:
  - offline
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 30000
workflow_history:
  - at: '2026-12-22T16:27:41Z'
    status: To Do
  - at: '2026-12-23T11:36:37Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T12:19:38Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Não encontrei cache persistente do Firestore no código.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Edições offline são sincronizadas após reconectar e reiniciar
- [x] #2 Conflitos são mostrados ao usuário
- [x] #3 A interface informa o que exige rede
- [x] #4 O logout apaga o cache da conta
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Tarefas, projetos, caixa de entrada, modelos e notas podem ser editados sem conexão: a fila fica no aparelho, por conta, e é enviada ao reconectar, mesmo após reiniciar (ADR-113). Conflitos mostram as duas versões e pedem decisão. Uma faixa diz o que exige internet. A cópia para abrir sem conexão é opcional por aparelho; sair da conta apaga a fila e a cópia. Verificado: pnpm check, regras, 336 E2E em desktop e celular, 168 no WebKit e o build com service worker e rede cortada no Chromium. Não verificado: celular real, Firefox e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
