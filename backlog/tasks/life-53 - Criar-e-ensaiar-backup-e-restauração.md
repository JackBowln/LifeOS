---
id: LIFE-53
title: Criar e ensaiar backup e restauração
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-22T21:48:37Z'
field_updated_at:
  status: '2026-12-22T21:48:37.990Z'
  assignee: '2026-12-22T21:40:14.450Z'
  content: '2026-12-22T21:48:37.990Z'
labels:
  - seguranca
milestone: m-1
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: medium
type: feature
ordinal: 57000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-22T21:40:14Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T21:48:37Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Salvar e restaurar documentos, contas e arquivos do LifeOS, com um ensaio completo fora de produção.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma restauração completa foi ensaiada fora de produção
- [x] #2 O procedimento está documentado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Script tools/backup.mjs (salvar, restaurar, conferir) e procedimento em docs/BACKUP.md. ADR-098. O ensaio pnpm test:backup usa o app nos emuladores: cria dados, salva, apaga tudo, restaura e confere, em desktop e celular emulado; também entrou no CI. Senhas e tokens de integração ficam fora do backup. Não feito: backup do projeto real e restauração num projeto Firebase novo.
<!-- SECTION:FINAL_SUMMARY:END -->
