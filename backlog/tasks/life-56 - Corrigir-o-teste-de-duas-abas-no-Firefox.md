---
id: LIFE-56
title: Corrigir o teste de duas abas no Firefox
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2027-01-02T03:07:03Z'
field_updated_at:
  status: '2027-01-02T02:59:31.382Z'
  assignee: '2027-01-02T02:59:31.382Z'
  content: '2027-01-02T03:07:03.553Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
notas-protecao.spec.ts está pulado só no Firefox (ADR-082).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 O teste passa no Firefox no CI sem ser pulado
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22: segundo caso no CI (run 51183029113). No teste de editar compra da Casa, a segunda aba da mesma sessão ficou em 'Carregando a Casa…' nas 3 tentativas, só no Firefox. O teste passou a usar uma sessão separada. Falta saber se duas abas também travam no Firefox real, fora do emulador.

2027-01-02: o Firefox dos testes abre no macOS 27 com CFFIXED_USER_HOME (ADR-163). O teste não é mais pulado, e a edição de compra na Casa voltou a usar duas abas da mesma sessão. No Mac: 11 repetições seguidas do conflito com o build, 5 da Casa, e 91 testes de notas, Casa, tarefas, diálogos, conexão e app instalado no Firefox. Causa da falha antiga não identificada. Falta o CI confirmar, depois do envio ao GitHub.
<!-- SECTION:NOTES:END -->
