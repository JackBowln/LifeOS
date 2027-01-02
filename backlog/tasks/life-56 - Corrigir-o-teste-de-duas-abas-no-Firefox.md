---
id: LIFE-56
title: Corrigir o teste de duas abas no Firefox
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2027-01-02T10:45:48Z'
field_updated_at:
  status: '2027-01-02T10:45:48.960Z'
  assignee: '2027-01-02T02:59:31.382Z'
  content: '2027-01-02T10:45:48.960Z'
labels:
  - qualidade
milestone: m-2
dependencies: []
references:
  - docs/DECISIONS.md
priority: low
type: bug
ordinal: 60000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
  - at: '2027-01-02T02:59:31Z'
    from: To Do
    status: In Progress
  - at: '2027-01-02T03:07:03Z'
    checked: {dod: [3]}
  - at: '2027-01-02T10:45:48Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
notas-protecao.spec.ts está pulado só no Firefox (ADR-082).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O teste passa no Firefox no CI sem ser pulado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22: segundo caso no CI (run 51183029113). No teste de editar compra da Casa, a segunda aba da mesma sessão ficou em 'Carregando a Casa…' nas 3 tentativas, só no Firefox. O teste passou a usar uma sessão separada. Falta saber se duas abas também travam no Firefox real, fora do emulador.

2027-01-02: o Firefox dos testes abre no macOS 27 com CFFIXED_USER_HOME (ADR-163). O teste não é mais pulado, e a edição de compra na Casa voltou a usar duas abas da mesma sessão. No Mac: 11 repetições seguidas do conflito com o build, 5 da Casa, e 91 testes de notas, Casa, tarefas, diálogos, conexão e app instalado no Firefox. Causa da falha antiga não identificada. Falta o CI confirmar, depois do envio ao GitHub.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
O teste de duas abas roda no Firefox sem ser pulado e passou no CI de 2027-01-02 (execução 53282053340), assim como a edição de compra em duas abas. A causa da falha antiga não foi identificada (ADR-163).
<!-- SECTION:FINAL_SUMMARY:END -->
