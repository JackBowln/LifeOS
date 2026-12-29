---
id: LIFE-115
title: Ignorar espaços nas pontas das chaves das integrações
status: Done
assignee:
  - '@claude'
created_date: '2026-12-29T15:58:04Z'
updated_date: '2026-12-29T16:00:41Z'
field_updated_at:
  status: '2026-12-29T16:00:41.947Z'
  assignee: '2026-12-29T15:58:12.329Z'
  content: '2026-12-29T16:00:41.948Z'
labels:
  - conexoes
milestone: m-1
dependencies: []
priority: medium
type: bug
ordinal: 115000
workflow_history:
  - at: '2026-12-29T15:58:04Z'
    status: To Do
  - at: '2026-12-29T15:58:12Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T16:00:41Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Em 2026-12-29, o Client ID do GitHub foi guardado com um espaço antes e outro depois, vindos da colagem, e a conexão dava 404 no GitHub. O terminal esconde o valor, então o erro não aparece ao guardar. As funções devem ignorar espaços e quebras de linha nas pontas de todas as chaves.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma chave guardada com espaços ou quebra de linha nas pontas funciona como se não os tivesse
- [x] #2 A regra vale para todas as chaves de integração, sem depender de quem as usa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
As funções ignoram espaços e quebras de linha nas pontas de todas as chaves de integração. A regra fica em um único ponto, onde os segredos são declarados, e vale também para os novos. Verificado com teste dos 16 segredos (falha sem a correção), pnpm check e E2E das integrações em desktop e celular. Sem tela nova. Não publicado: só vale nas funções publicadas a partir desta versão.
<!-- SECTION:FINAL_SUMMARY:END -->
